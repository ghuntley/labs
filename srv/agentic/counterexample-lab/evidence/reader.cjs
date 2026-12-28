// Minimal adapter for node challenge.js ./reader.cjs.
// Replace accepts with a synchronous call to your actual local reader.
// This toy format requires exactly one 'get <name>' line ending in LF.
exports.valid = "get tea\n";
exports.suffix = "get mug\n";
exports.accepts = bytes => /^get [a-z]+\n/.test(bytes); // BUG: accepts trailing bytes.
// To repair, replace that line with:
// exports.accepts = bytes => /^get [a-z]+\n$/.test(bytes);
// Map only a defined parse refusal to false. Let setup errors throw.
// Optional: exports.sameFailure = tail => ...; // retain only a narrower failure class
