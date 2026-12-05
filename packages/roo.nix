# The roo game: everything under games/roo/, copied verbatim into the store.
# Plain ES modules, no build step. Served by nginx at /roo/ (nixos/web.nix).
{ lib, stdenvNoCC }:

stdenvNoCC.mkDerivation {
  pname = "roo";
  version = "0.1.0";

  src = lib.fileset.toSource {
    root = ../games/roo;
    fileset = ../games/roo;
  };

  dontConfigure = true;
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    mkdir -p $out
    cp -r . $out/
    runHook postInstall
  '';
}
