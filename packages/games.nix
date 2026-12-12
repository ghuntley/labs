# All games: everything under games/, copied verbatim into the store.
# Plain ES modules, no build step. Served by nginx at /games/ (nixos/web.nix).
{ lib, stdenvNoCC }:

stdenvNoCC.mkDerivation {
  pname = "labs-games";
  version = "0.1.0";

  src = lib.fileset.toSource {
    root = ../games;
    fileset = ../games;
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
