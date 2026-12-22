// Save and reopen a disposable Illustrator file to verify embedded quick picks.
(function () {
    $.evalFile(new File(File($.fileName).parent.parent + "/host/host.jsx"));
    var file = new File(Folder.temp + "/blt-" + new Date().getTime() + ".ai");
    if (file.exists) throw Error("Temporary file already exists");
    var doc = app.documents.add();
    try {
        var payload = encodeURIComponent('[{"name":"Map*","mode":"wildcard","visible":true,"locked":false}]');
        var empty = bulkLayerProject();
        if (empty.indexOf("project:") !== 0) throw Error("Cannot read new project");
        doc.saveAs(file);
        empty = bulkLayerProject();
        var saved = bulkLayerProject(empty, payload);
        if (doc.saved || saved !== empty + payload || bulkLayerProject() !== saved)
            throw Error("Metadata not saved or document not marked modified");
        if (bulkLayerProject(empty, "") !== "project-changed") throw Error("Stale write accepted");
        doc.save();
        doc.close(SaveOptions.DONOTSAVECHANGES);
        doc = null;
        doc = app.open(file);
        if (bulkLayerProject() !== saved) throw Error("Quick picks missing after reopen");
        if (bulkLayerProject(saved, "") !== empty || bulkLayerProject() !== empty)
            throw Error("Could not remove final pick");
        return "PASS";
    } finally {
        if (doc) doc.close(SaveOptions.DONOTSAVECHANGES);
        if (file.exists) file.remove();
    }
}());
