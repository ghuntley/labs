# Static site from github:ghuntley/noyaml, without the repo metadata.
{ stdenvNoCC, noyaml }:

stdenvNoCC.mkDerivation {
  pname = "noyaml";
  version = noyaml.shortRev;

  src = noyaml;

  dontConfigure = true;
  dontBuild = true;
  installPhase = ''
    runHook preInstall
    mkdir -p $out
    cp -r *.html *.css *.png index lib monarch playground typedoc-theme $out/
    runHook postInstall
  '';
}
