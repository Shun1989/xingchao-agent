// Compiled in a disposable STA process against the local SOLIDWORKS interop assembly.
// No instance creation, activation, selection changes, document writes or rebuilds.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using SolidWorks.Interop.sldworks;

namespace Xingchao {
    public static class SolidWorksInspection {
        // Fixed diagnostic vocabulary only; no file, session or model identifiers.
        public static string Stage = "connect";
        [DllImport("ole32.dll", PreserveSig = false)]
        private static extern void GetRunningObjectTable(int reserved, out IRunningObjectTable table);

        [DllImport("ole32.dll", PreserveSig = false)]
        private static extern void CreateBindCtx(int reserved, out IBindCtx context);

        private static void Require(bool ok, string issue) {
            if (!ok) throw new InvalidOperationException("sw-" + issue);
        }

        private static bool SameFile(string left, string right) {
            return !String.IsNullOrEmpty(left) && !String.IsNullOrEmpty(right)
                && String.Equals(Path.GetFullPath(left), Path.GetFullPath(right), StringComparison.OrdinalIgnoreCase);
        }

        [DllImport("user32.dll")]
        private static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int processId);

        private static int Owner(IModelDoc2 model) {
            var view = model.ActiveView as IModelView;
            Require(view != null, "view");
            int pid;
            Require(GetWindowThreadProcessId(new IntPtr(view.GetViewHWndx64()), out pid) != 0 && pid > 0, "view");
            return pid;
        }

        private static IModelDoc2 MatchDocument(string target, out ISldWorks selected) {
            selected = null;
            IModelDoc2 document = null;
            IRunningObjectTable table;
            IBindCtx context;
            IEnumMoniker entries;
            GetRunningObjectTable(0, out table);
            CreateBindCtx(0, out context);
            table.EnumRunning(out entries);
            var entry = new IMoniker[1];
            // Resolve the selected file's registered view first. A busy, unrelated
            // SOLIDWORKS session must never be asked to look up this file.
            var instances = new Dictionary<int, IMoniker>();
            while (entries.Next(1, entry, IntPtr.Zero) == 0) {
                string name;
                try {
                    entry[0].GetDisplayName(context, null, out name);
                } catch (COMException) { continue; }
                var match = Regex.Match(name ?? "", @"^!?SolidWorks_PID_(\d+)$", RegexOptions.IgnoreCase);
                if (match.Success) {
                    instances[Int32.Parse(match.Groups[1].Value)] = entry[0];
                    continue;
                }
                if (!String.Equals(target, name, StringComparison.OrdinalIgnoreCase)) continue;
                Require(document == null, "ambiguous-session");
                object registered;
                Require(table.GetObject(entry[0], out registered) == 0, "not-open");
                document = registered as IModelDoc2;
                Require(document != null && SameFile(document.GetPathName(), target), "document");
            }
            Require(document != null, "not-open");
            int pid = Owner(document);
            using (var process = Process.GetProcessById(pid)) {
                Require(String.Equals(process.ProcessName, "SLDWORKS", StringComparison.OrdinalIgnoreCase), "process");
            }
            IMoniker instance;
            Require(instances.TryGetValue(pid, out instance), "session");
            object app;
            Require(table.GetObject(instance, out app) == 0, "session");
            selected = app as ISldWorks;
            Require(selected != null && selected.GetProcessID() == pid, "session");
            Require(Object.ReferenceEquals(document, selected.IActiveDoc2), "not-active");
            return document;
        }

        private static void CheckSaved(IModelDoc2 model, string file, int kind) {
            Require(model != null && model.GetType() == kind && SameFile(model.GetPathName(), file), "document");
            Require(!model.IsOpenedViewOnly() && !model.GetSaveFlag(), "unsaved");
            Require(model.Extension.NeedsRebuild2 == 0, "needs-rebuild");
        }

        private sealed class Snapshot {
            public string instance;
            public string path;
            public string configuration;
            public int stamp;
            public double[] transform;
            public long written;
            public long bytes;
        }

        private sealed class MotionOptions {
            public string axis = "";
            public double startMm = 0;
            public double endMm = 0;
            public int samples = 0;
            public string[] movingInstances = new string[0];
        }

        private sealed class InspectionOptions {
            public string[] configurations = new string[0];
            public MotionOptions motion = null;
        }

        private static Snapshot[] ReadComponents(IAssemblyDoc assembly, Dictionary<string,List<IBody2>> solids) {
            Stage = "inventory";
            Require(!assembly.HasUnloadedComponents() && assembly.GetLightWeightComponentCount() == 0, "unloaded");
            var count = assembly.GetComponentCount(true);
            Require(count >= 2 && count <= 500, "assembly-scope");
            var components = assembly.GetComponents(true) as object[];
            Require(components != null && components.Length == count, "component-count");
            var rows = new List<Snapshot>();
            var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (object item in components) {
                Stage = "component-state";
                var c = item as IComponent2;
                Require(c != null, "component");
                int state = c.GetSuppression2();
                // swComponentFullyResolved or swComponentResolved. Never force resolution.
                Require((state == 2 || state == 3) && c.IsLoaded() && !c.IsSuppressed(), "component-state");
                Require(!c.IsVirtual && !c.IsSpeedPak && !c.IsGraphicsOnly && !c.IsEnvelope(), "component-kind");
                var part = c.GetModelDoc2() as IModelDoc2;
                Require(part != null, "component-document");
                // GetComponents(true) includes the subassembly node on nested projects.
                // Its resolved leaf components are inspected below, while the node itself
                // is retained in the configuration tree but excluded from the BOM rows.
                if (part.GetType() == 2) continue;
                Require(part.GetType() == 1, "component-type");
                // Physical instance count and the source BOM must agree for the supported flat scope.
                Stage = "bom-exclusion";
                var exclusions = c.GetExcludeFromBOM2(1, null) as Array;
                Require(exclusions != null && exclusions.Length == 1 && !(bool)exclusions.GetValue(0), "bom-exclusion");
                string file = c.GetPathName();
                Require(Regex.IsMatch(file ?? "", @"^[A-Za-z]:\\") &&
                        String.Equals(Path.GetExtension(file), ".sldprt", StringComparison.OrdinalIgnoreCase), "part-file");
                Stage = "part-state";
                CheckSaved(part, file, 1);
                var config = c.ReferencedConfiguration;
                var configuration = part.GetConfigurationByName(config) as IConfiguration;
                Require(configuration != null && !configuration.NeedsRebuild && !configuration.IsSpeedPak(), "part-configuration");
                Stage = "solid-bodies";
                object info;
                // swSolidBody = 0. Use actual component bodies, including assembly-level cuts.
                var bodies = c.GetBodies3(0, out info) as object[];
                Require(bodies != null && bodies.Length > 0, "missing-solid");
                var position = c.Transform2;
                var matrix = position == null ? null : position.ArrayData as double[];
                Require(matrix != null && matrix.Length == 16, "transform");
                var copies = new List<IBody2>();
                foreach (object value in bodies) {
                    var body = value as IBody2;
                    Require(body != null && body.GetType() == 0 && !body.IsMeshBody() && !body.IsGraphicsBody(), "unsupported-body");
                    if (solids != null) {
                        var copy = Copy(body);
                        Require(copy.ApplyTransform(position), "transform-copy");
                        copies.Add(copy);
                    }
                }
                var name = c.Name2;
                Require(!String.IsNullOrWhiteSpace(name) && names.Add(name), "component-name");
                if (solids != null) solids.Add(name, copies);
                var partFile = new FileInfo(file);
                Require(partFile.Exists && partFile.Length > 0, "unavailable-part");
                rows.Add(new Snapshot {
                    path = file, instance = name, configuration = config, stamp = part.GetUpdateStamp(), transform = matrix,
                    written = partFile.LastWriteTimeUtc.Ticks, bytes = partFile.Length
                });
            }
            Require(rows.Count >= 2 && rows.Count <= 500, "assembly-scope");
            rows.Sort((a,b) => StringComparer.Ordinal.Compare(a.instance,b.instance));
            return rows.ToArray();
        }


        // The document interference manager can mark a model dirty on some versions.
        // Work only with temporary copies in assembly coordinates. No document-level analysis,
        // options, selections, transient graphics or preference changes are needed.
        private static IBody2 Copy(IBody2 body) {
            var copy = body.Copy() as IBody2;
            Require(copy != null && copy.IsTemporaryBody() && copy.GetType() == 0, "temporary-body");
            return copy;
        }

        private static double Intersect(IModeler modeler, IBody2 first, IBody2 second) {
            Stage = "pair";
            object facesA = null, facesB = null, result = null;
            // Bodies are already transformed into top-level assembly coordinates.
            // This API returns the actual intersected temporary body.
            bool overlap = modeler.CheckInterferenceBetweenTwoBodies(first, second, false, out facesA, out facesB, out result);
            var regions = result as object[];
            if (!overlap) {
                Require(result == null || (regions != null && regions.Length == 0), "unexpected-overlap");
                return 0;
            }
            Require(regions != null && regions.Length > 0, "missing-intersection");
            double total = 0;
            foreach (object value in regions) {
                var region = value as IBody2;
                Require(region != null && region.GetType() == 0 && region.IsTemporaryBody(), "intersection-type");
                var mass = region.GetMassProperties(1.0) as double[];
                Require(mass != null && mass.Length >= 4 && mass[3] > 0 && !Double.IsInfinity(mass[3]), "volume");
                total += mass[3] * 1e9; // SOLIDWORKS cubic metres to cubic millimetres.
            }
            return total;
        }

        private static List<object> InspectPairs(IModeler modeler, Snapshot[] rows, Dictionary<string,List<IBody2>> solids) {
            Require(modeler != null, "no-modeler");
            var clashes = new List<object>();
            for (int i = 0; i < rows.Length; i++) {
                for (int j = i + 1; j < rows.Length; j++) {
                    var first = rows[i].instance;
                    var second = rows[j].instance;
                    double volume = 0;
                    foreach (var a in solids[first]) foreach (var b in solids[second]) {
                        volume += Intersect(modeler, a, b);
                    }
                    if (volume > 0) {
                        Require(clashes.Count < 2500, "too-many-pairs");
                        clashes.Add(new { first = first, second = second, volumeMm3 = volume });
                    }
                }
            }
            return clashes;
        }

        private static double[] Box(IBody2 body) {
            var values = body.GetBodyBox() as double[];
            Require(values != null && values.Length == 6, "body-box");
            return values;
        }

        private static double AxisGap(double a1, double a2, double b1, double b2) {
            if (a2 < b1) return b1 - a2;
            if (b2 < a1) return a1 - b2;
            return 0;
        }

        private static double Clearance(IList<Snapshot> rows, Dictionary<string,List<IBody2>> solids) {
            double minimum = Double.PositiveInfinity;
            for (int i = 0; i < rows.Count; i++) {
                for (int j = i + 1; j < rows.Count; j++) {
                    foreach (var first in solids[rows[i].instance]) foreach (var second in solids[rows[j].instance]) {
                        var a = Box(first);
                        var b = Box(second);
                        var dx = AxisGap(a[0], a[3], b[0], b[3]);
                        var dy = AxisGap(a[1], a[4], b[1], b[4]);
                        var dz = AxisGap(a[2], a[5], b[2], b[5]);
                        var gap = Math.Sqrt(dx * dx + dy * dy + dz * dz) * 1000.0;
                        if (gap < minimum) minimum = gap;
                    }
                }
            }
            Require(!Double.IsInfinity(minimum) && !Double.IsNaN(minimum), "clearance");
            return minimum;
        }

        private static MathTransform Translation(ISldWorks application, string axis, double millimetres) {
            var data = new double[] {
                1, 0, 0,
                0, 1, 0,
                0, 0, 1,
                0, 0, 0, 1, 0, 0, 0
            };
            var offset = millimetres / 1000.0;
            if (axis == "x") data[9] = offset;
            else if (axis == "y") data[10] = offset;
            else if (axis == "z") data[11] = offset;
            else Require(false, "motion-axis");
            var transform = application.IGetMathUtility().CreateTransform(data) as MathTransform;
            Require(transform != null, "motion-transform");
            return transform;
        }

        private static Dictionary<string,List<IBody2>> MotionCopies(
            ISldWorks application,
            IList<Snapshot> rows,
            Dictionary<string,List<IBody2>> source,
            MotionOptions options,
            double position
        ) {
            var moving = new HashSet<string>(options.movingInstances ?? new string[0], StringComparer.OrdinalIgnoreCase);
            var copies = new Dictionary<string,List<IBody2>>(StringComparer.Ordinal);
            var translation = Translation(application, options.axis, position);
            foreach (var row in rows) {
                Require(source.ContainsKey(row.instance), "motion-source");
                var current = new List<IBody2>();
                foreach (var body in source[row.instance]) {
                    var copy = Copy(body);
                    if (moving.Contains(row.instance)) Require(copy.ApplyTransform(translation), "motion-copy");
                    current.Add(copy);
                }
                copies.Add(row.instance, current);
            }
            return copies;
        }

        private static object[] MotionSamples(
            ISldWorks application,
            IModeler modeler,
            Snapshot[] rows,
            Dictionary<string,List<IBody2>> source,
            MotionOptions options,
            out double minimumClearance
        ) {
            Require(options != null && (options.axis == "x" || options.axis == "y" || options.axis == "z"), "motion-axis");
            Require(options.movingInstances != null && options.movingInstances.Length > 0, "motion-group");
            Require(options.samples >= 2 && options.samples <= 201
                && !Double.IsNaN(options.startMm) && !Double.IsInfinity(options.startMm)
                && !Double.IsNaN(options.endMm) && !Double.IsInfinity(options.endMm)
                && options.startMm <= options.endMm, "motion-range");
            var names = new HashSet<string>(rows.Select(row => row.instance), StringComparer.OrdinalIgnoreCase);
            foreach (var name in options.movingInstances) Require(names.Contains(name), "motion-instance");
            var samples = new List<object>();
            minimumClearance = Double.PositiveInfinity;
            for (int index = 0; index < options.samples; index++) {
                var position = options.samples == 1
                    ? options.startMm
                    : options.startMm + (options.endMm - options.startMm) * index / (options.samples - 1);
                var copies = MotionCopies(application, rows, source, options, position);
                var clashes = InspectPairs(modeler, rows, copies);
                var clearance = Clearance(rows, copies);
                minimumClearance = Math.Min(minimumClearance, clearance);
                samples.Add(new { positionMm = position, clashes = clashes, minClearanceMm = clearance });
            }
            Require(!Double.IsInfinity(minimumClearance), "clearance");
            return samples.ToArray();
        }

        private static object[] Strings(object value) {
            var values = value as Array;
            if (values == null) return new object[0];
            var output = new List<object>();
            foreach (object item in values) output.Add(item);
            return output.ToArray();
        }

        public static string Read(string file, string optionsJson) {
            var json = new JavaScriptSerializer();
            ISldWorks application;
            var document = MatchDocument(file, out application);
            Stage = "assembly-state";
            CheckSaved(document, file, 2);
            var assembly = (IAssemblyDoc)document;
            var active = document.ConfigurationManager.ActiveConfiguration;
            Require(active != null && !active.IsSpeedPak() && !active.NeedsRebuild, "configuration");
            Require(document.ISelectionManager.GetSelectedObjectCount2(-1) == 0, "selection");
            var originalConfiguration = active.Name;
            int stamp = document.GetUpdateStamp();
            long written = File.GetLastWriteTimeUtc(file).Ticks;
            var options = String.IsNullOrWhiteSpace(optionsJson)
                ? new InspectionOptions()
                : json.Deserialize<InspectionOptions>(optionsJson) ?? new InspectionOptions();
            var available = Strings(document.GetConfigurationNames());
            Require(available.Length > 0, "configuration-list");
            var requested = options.configurations;
            if (requested == null || requested.Length == 0) requested = new[] { originalConfiguration };
            var selected = new List<string>();
            foreach (var name in requested) {
                if (name == "*") {
                    selected.Clear();
                    foreach (var item in available) selected.Add(Convert.ToString(item));
                    break;
                }
                Require(available.Any(item => String.Equals(Convert.ToString(item), name, StringComparison.OrdinalIgnoreCase)), "configuration-name");
                if (!selected.Any(item => String.Equals(item, name, StringComparison.OrdinalIgnoreCase))) selected.Add(name);
            }
            Require(selected.Count > 0 && selected.Count <= 200, "configuration-list");
            var configurationResults = new List<object>();
            Snapshot[] activeRows = null;
            Dictionary<string,List<IBody2>> activeSolids = null;
            object[] activeClashes = null;
            try {
                foreach (var configurationName in selected) {
                    Stage = "configuration-switch";
                    if (!String.Equals(document.ConfigurationManager.ActiveConfiguration.Name, configurationName, StringComparison.OrdinalIgnoreCase))
                        Require(document.ShowConfiguration2(configurationName), "configuration-switch");
                    var current = document.ConfigurationManager.ActiveConfiguration;
                    Require(current != null && !current.IsSpeedPak() && !current.NeedsRebuild, "configuration");
                    var solids = new Dictionary<string,List<IBody2>>(StringComparer.Ordinal);
                    var rows = ReadComponents(assembly, solids);
                    var clashes = InspectPairs(application.IGetModeler(), rows, solids).ToArray();
                    var components = rows.Select(row => new { instance = row.instance, path = row.path, configuration = row.configuration }).ToArray();
                    configurationResults.Add(new { name = current.Name, active = String.Equals(current.Name, originalConfiguration, StringComparison.OrdinalIgnoreCase),
                        components = components, clashes = clashes });
                    if (String.Equals(current.Name, originalConfiguration, StringComparison.OrdinalIgnoreCase)) {
                        activeRows = rows;
                        activeSolids = solids;
                        activeClashes = clashes;
                    }
                }
                Require(activeRows != null && activeSolids != null && activeClashes != null, "active-configuration");
                object motion = null;
                if (options.motion != null) {
                    double minimum;
                    var samples = MotionSamples(application, application.IGetModeler(), activeRows, activeSolids, options.motion, out minimum);
                    motion = new { axis = options.motion.axis, startMm = options.motion.startMm, endMm = options.motion.endMm,
                        samples = options.motion.samples, movingInstances = options.motion.movingInstances, minClearanceMm = minimum, samplesResult = samples };
                }
                Stage = "restore";
                if (!String.Equals(document.ConfigurationManager.ActiveConfiguration.Name, originalConfiguration, StringComparison.OrdinalIgnoreCase))
                    Require(document.ShowConfiguration2(originalConfiguration), "configuration-restore");
                Stage = "verification";
                CheckSaved(document, file, 2);
                Require(Object.ReferenceEquals(document, application.IActiveDoc2)
                    && stamp == document.GetUpdateStamp() && written == File.GetLastWriteTimeUtc(file).Ticks
                    && originalConfiguration == document.ConfigurationManager.ActiveConfiguration.Name
                    && document.ISelectionManager.GetSelectedObjectCount2(-1) == 0, "changed");
                var componentsOutput = activeRows.Select(row => new { instance = row.instance, path = row.path, configuration = row.configuration }).ToArray();
                return json.Serialize(new { revision = application.RevisionNumber(), path = document.GetPathName(),
                    configuration = originalConfiguration, components = componentsOutput, clashes = activeClashes,
                    configurations = configurationResults.ToArray(), motion = motion });
            } finally {
                if (!String.Equals(document.ConfigurationManager.ActiveConfiguration.Name, originalConfiguration, StringComparison.OrdinalIgnoreCase))
                    document.ShowConfiguration2(originalConfiguration);
            }
        }
    }
}
