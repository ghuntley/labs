# Complete offline Wasmer 7.6.0 Wasm guest runtimes (1,277 .wasm files)
# and interpreter tools for Blood Ouroboros (/art/quine/).
# Source release: https://github.com/ghuntley/blood-ouroboros/releases/tag/v0.9-9502-runtimes
{
  stdenvNoCC,
  fetchurl,
  zstd,
}:

let
  guestsArchive = fetchurl {
    url = "https://github.com/ghuntley/blood-ouroboros/releases/download/v0.9-9502-runtimes/guests.tar.zst";
    hash = "sha256-Z7lt5C8Sw3pvkTlvU+zdAoU6YoHpyKpw2VlAKIvW2nA=";
  };

  toolsArchive = fetchurl {
    url = "https://github.com/ghuntley/blood-ouroboros/releases/download/v0.9-9502-runtimes/tools.tar.zst";
    hash = "sha256-3qhzme+RcD3aqzFvqkcw9EC9lzXEsFWYTUVbrHJUbGM=";
  };
in
stdenvNoCC.mkDerivation {
  pname = "blood-ouroboros-runtimes";
  version = "0.9-9502";

  nativeBuildInputs = [ zstd ];

  dontUnpack = true;
  dontConfigure = true;
  dontBuild = true;
  dontFixup = true;

  installPhase = ''
    runHook preInstall
    mkdir -p $out
    zstd -dc ${guestsArchive} | tar -C $out -xf -
    zstd -dc ${toolsArchive} | tar -C $out -xf -
    chmod -R a+rX $out
    runHook postInstall
  '';
}
