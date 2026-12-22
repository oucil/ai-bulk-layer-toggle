// CEP passes a percent-encoded string, never raw layer names in script source.
function bulkLayerToggle(encodedName, visible, mode) {
    if (!app.documents.length) return "no-document";
    var name = decodeURIComponent(encodedName);
    if (!name.length || typeof visible !== "boolean") return "invalid";
    if (mode === undefined) mode = "exact";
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

    function visit(layers, hiddenParent) {
        var i, layer, match;
        for (i = 0; i < layers.length; i++) {
            layer = layers[i];
            match = matches(layer.name);
            // Show ancestors before children and hide children before ancestors.
            if (match && visible) apply(layer);
            if (match && visible && hiddenParent && layer.visible) blocked++;
            visit(layer.layers, hiddenParent || !layer.visible);
            if (match && !visible) apply(layer);
        }
    }

    function apply(layer) {
        matched++;
        try {
            if (layer.visible !== visible) layer.visible = visible;
            if (layer.visible !== visible) failed++;
        } catch (error) {
            failed++;
        }
    }

    visit(app.activeDocument.layers, false);
    return [matched, failed, blocked].join(",");
}
