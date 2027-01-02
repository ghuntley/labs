# All games: everything under games/, copied verbatim into the store.
# Plain ES modules, no build step. Served by nginx at /games/ (nixos/web.nix).
{ lib, stdenvNoCC }:

let
  # Large, rarely changing recordings get their own store path, so that
  # deploys of other games do not copy them again.
  voices = ../games/stormlight/voice;
  voiceStore = builtins.path { path = voices; name = "stormlight-voice"; };
in
stdenvNoCC.mkDerivation {
  pname = "labs-games";
  version = "0.1.0";

  src = lib.fileset.toSource {
    root = ../games;
    fileset = lib.fileset.difference ../games voices;
  };

  dontConfigure = true;
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    mkdir -p $out
    cp -r . $out/
    ln -s ${voiceStore} $out/stormlight/voice
    runHook postInstall
  '';
}
