{
  lib,
  buildNpmPackage,
  nodejs_22,
}:
let
  root = ../services/realtime;
in
buildNpmPackage {
  pname = "labs-realtime";
  version = "1.0.0";
  nodejs = nodejs_22;
  src = lib.fileset.toSource {
    inherit root;
    fileset = lib.fileset.unions [
      (lib.fileset.difference (lib.fileset.fileFilter (file: file.hasExt "mjs") root) (
        lib.fileset.maybeMissing (root + "/node_modules")
      ))
      (root + "/package.json")
      (root + "/package-lock.json")
    ];
  };
  npmDepsHash = "sha256-IDKDUZNL836UqkYwY7kgkjxsyPiS6V4adqXlwDy11bI=";
  npmFlags = [
    "--ignore-scripts"
    "--omit=optional"
  ];
  dontNpmBuild = true;
  installPhase = ''
    runHook preInstall
    mkdir -p $out/lib/labs-realtime $out/bin
    cp -r *.mjs package.json node_modules $out/lib/labs-realtime/
    ln -s ${nodejs_22}/bin/node $out/bin/node
    runHook postInstall
  '';
}
