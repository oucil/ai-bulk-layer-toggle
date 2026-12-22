// Run with File > Scripts > Other Script. Only the temporary document is edited.
(function () {
    $.evalFile(new File(File($.fileName).parent.parent + "/host/host.jsx"));
    var doc = app.documents.add();
    try {
        var a = doc.layers[0], b = doc.layers.add(), parent = doc.layers.add();
        var child = parent.layers.add(), other = doc.layers.add();
        a.name = b.name = child.name = "Labels";
        other.name = "labels";
        a.visible = false;
        b.locked = true;
        function check(value) {
            var result = bulkLayerToggle("Labels", value);
            if (result !== "3,0,0" || a.visible !== value || b.visible !== value ||
                child.visible !== value || !b.locked || !parent.visible || !other.visible) {
                throw Error("Visibility " + value + " failed (" + result + ")");
            }
        }
        check(true);
        check(false);
        if (bulkLayerToggle("L?b*", true, "wildcard") !== "3,0,0" || !child.visible || !a.visible)
            throw Error("Wildcard failed");
        if (bulkLayerToggle(encodeURIComponent("^L(abel|ine)s$"), false, "regex") !== "3,0,0" ||
            child.visible || a.visible || b.visible || !other.visible) throw Error("Regex failed");
        if (bulkLayerToggle("%5B", true, "regex") !== "invalid-regex" || child.visible)
            throw Error("Invalid regex changed layers");
        parent.visible = false;
        var result = bulkLayerToggle("Labels", true);
        if (result !== "3,0,1" || !child.visible || parent.visible) throw Error("Hidden parent " + result);
        parent.visible = true;
        a.visible = false;
        if (bulkLayerToggle("Lab*", true, "wildcard", "locked") !== "3,0,0" ||
            !a.locked || !b.locked || !child.locked || parent.locked || other.locked ||
            a.visible || !b.visible) throw Error("Lock failed");
        if (bulkLayerToggle("^Labels$", false, "regex", "locked") !== "3,0,0" ||
            a.locked || b.locked || child.locked || a.visible || !b.visible) throw Error("Unlock failed");
        parent.name = "Labels";
        if (bulkLayerToggle("Labels", true, "exact", "locked") !== "4,0,0" ||
            !parent.locked || !child.locked) throw Error("Nested lock failed");
        if (bulkLayerToggle("Labels", false, "exact", "locked") !== "4,0,0" ||
            parent.locked || child.locked) throw Error("Nested unlock failed");
        parent.name = "Container";
        child.locked = true;
        parent.locked = true;
        var nested = bulkLayerToggle("Labels", false, "exact", "locked");
        if (nested !== "3,0,1" || !parent.locked || child.locked)
            throw Error("Locked parent " + nested);
        return "PASS";
    } finally {
        doc.close(SaveOptions.DONOTSAVECHANGES);
    }
}());
