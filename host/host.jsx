// CEP passes a percent-encoded string, never raw layer names in script source.
function bulkLayerToggle(encodedName, value, mode, property, expected) {
    if (expected !== undefined) {
        var check = bulkLayerProject(expected);
        if (check !== "ok") return check;
    }
    if (!app.documents.length) return "no-document";
    var name = decodeURIComponent(encodedName);
    if (!name.length || typeof value !== "boolean") return "invalid";
    if (mode === undefined) mode = "exact";
    if (property === undefined) property = "visible";
    if (property !== "visible" && property !== "locked") return "invalid";
    var restrictive = property === "locked";
    var releasing = value !== restrictive;
    var regex;
    if (mode === "regex") {
        try {
            regex = new RegExp(name);
        } catch (error) {
            return "invalid-regex";
        }
    } else if (mode !== "exact" && mode !== "wildcard") {
        return "invalid";
    }

    // Retry from the most recent star, keeping regex syntax literal in wildcard mode.
    function wildcard(text) {
        var i = 0, j = 0, star = -1, retry = 0;
        while (i < text.length) {
            var token = name.charAt(j);
            if (token === "*") {
                star = j++;
                retry = i;
            } else if (token === "?" || token === text.charAt(i)) {
                i++;
                j++;
            } else if (star >= 0) {
                j = star + 1;
                i = ++retry;
            } else {
                return false;
            }
        }
        while (name.charAt(j) === "*") j++;
        return j === name.length;
    }

    function matches(text) {
        if (mode === "wildcard") return wildcard(text);
        if (mode === "regex") return regex.test(text);
        return text === name;
    }

    var matched = 0, failed = 0, blocked = 0;

    function visit(layers, restrictedParent) {
        var i, layer, match;
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            match = matches(layer.name);
            // Show/unlock parents first. Hide/lock children first.
            if (match && releasing) apply(layer);
            if (match && releasing && restrictedParent && layer[property] === value) blocked++;
            visit(layer.layers, restrictedParent || layer[property] === restrictive);
            if (match && !releasing) apply(layer);
        }
    }

    function apply(layer) {
        matched++;
        try {
            if (layer[property] !== value) layer[property] = value;
            if (layer[property] !== value) failed++;
        } catch (error) {
            failed++;
        }
    }

    visit(app.activeDocument.layers, false);
    return [matched, failed, blocked].join(",");
}

// The snapshot includes document identity and the previous payload so a delayed
// panel action cannot overwrite another document or a newer edit.
function bulkLayerProject(expected, replacement) {
    if (!app.documents.length) return "no-document";
    try {
        var doc = app.activeDocument;
        var identity = doc.name;
        try { identity = doc.fullName.fsName || identity; } catch (unsaved) {}
        if (!ExternalObject.AdobeXMPScript) {
            ExternalObject.AdobeXMPScript = new ExternalObject("lib:AdobeXMPScript");
        }
        var ns = "https://ecms.io/ai-bulk-layer-toggle/1.0/";
        XMPMeta.registerNamespace(ns, "blt");
        var meta = new XMPMeta(doc.XMPString);
        var prefix = "project:" + encodeURIComponent(identity) + ":";
        var current = meta.getProperty(ns, "picks");
        var snapshot = prefix + (current ? String(current) : "");
        if (expected === undefined) return snapshot;
        if (snapshot !== expected) return "project-changed";
        if (replacement === undefined) return "ok";

        if (replacement === "") meta.deleteProperty(ns, "picks");
        else meta.setProperty(ns, "picks", replacement);
        doc.XMPString = meta.serialize();
        // Metadata alone does not reliably trigger Illustrator's save prompt.
        doc.saved = false;
        return prefix + replacement;
    } catch (error) {
        return "metadata-error";
    }
}
