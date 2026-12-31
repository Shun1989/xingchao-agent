// Compiled in a disposable STA process against the local SOLIDWORKS interop assembly.
// No instance creation, activation, selection changes, document writes or rebuilds.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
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

        private static Snapshot[] ReadComponents(IAssemblyDoc assembly, Dictionary<string,List<IBody2>> solids) {
            Stage = "inventory";
            Require(!assembly.HasUnloadedComponents() && assembly.GetLightWeightComponentCount() == 0, "unloaded");
            var count = assembly.GetComponentCount(false);
            Require(count >= 2 && count <= 500 && count == assembly.GetComponentCount(true), "assembly-scope");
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
                // Physical instance count and the source BOM must agree for the supported flat scope.
                Stage = "bom-exclusion";
                var exclusions = c.GetExcludeFromBOM2(1, null) as Array;
                Require(exclusions != null && exclusions.Length == 1 && !(bool)exclusions.GetValue(0), "bom-exclusion");
                string file = c.GetPathName();
                Require(Regex.IsMatch(file ?? "", @"^[A-Za-z]:\\") &&
                        String.Equals(Path.GetExtension(file), ".sldprt", StringComparison.OrdinalIgnoreCase), "part-file");
                Stage = "part-state";
                var part = c.GetModelDoc2() as IModelDoc2;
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
        public static string Read(string file) {
            var json = new JavaScriptSerializer();
            ISldWorks application;
            var document = MatchDocument(file, out application);
            Stage = "assembly-state";
            CheckSaved(document, file, 2);
            var assembly = (IAssemblyDoc)document;
            var active = document.ConfigurationManager.ActiveConfiguration;
            Require(active != null && !active.IsSpeedPak() && !active.NeedsRebuild, "configuration");
            Require(document.ISelectionManager.GetSelectedObjectCount2(-1) == 0, "selection");
            string configuration = active.Name;
            int stamp = document.GetUpdateStamp();
            long written = File.GetLastWriteTimeUtc(file).Ticks;
            var solids = new Dictionary<string,List<IBody2>>(StringComparer.Ordinal);
            var before = ReadComponents(assembly, solids);
            var components = new List<object>();
            foreach (var row in before) {
                components.Add(new { instance = row.instance, path = row.path, configuration = row.configuration });
            }
            var clashes = InspectPairs(application.IGetModeler(), before, solids);
            Stage = "verification";
            CheckSaved(document, file, 2);
            Require(Object.ReferenceEquals(document, application.IActiveDoc2)
                && stamp == document.GetUpdateStamp() && written == File.GetLastWriteTimeUtc(file).Ticks
                && configuration == document.ConfigurationManager.ActiveConfiguration.Name
                && document.ISelectionManager.GetSelectedObjectCount2(-1) == 0
                && json.Serialize(before) == json.Serialize(ReadComponents(assembly, null)), "changed");
            return json.Serialize(new { revision = application.RevisionNumber(), path = document.GetPathName(),
                configuration = configuration, components = components, clashes = clashes });
        }
    }
}
