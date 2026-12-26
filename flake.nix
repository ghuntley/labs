{
  description = "NixOS configuration for host labs-ghuntley-com";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-26.05";
    # No nixpkgs input upstream: its NixOS module uses the system pkgs.
    vscode-server.url = "github:nix-community/nixos-vscode-server";
    noyaml = {
      url = "github:ghuntley/noyaml";
      flake = false;
    };
  };

  outputs =
    inputs@{
      self,
      nixpkgs,
      vscode-server,
      ...
    }:
    let
      labs = nixpkgs.lib.nixosSystem {
        specialArgs = { inherit inputs; };
        modules = [
          vscode-server.nixosModules.default
          ./nixos/configuration.nix
          {
            system.configurationRevision = self.rev or self.dirtyRev or "unknown";
          }
        ];
      };
    in
    {
      nixosConfigurations = {
        labs-ghuntley-com = labs;
        # Alias for the pre-rename hostname, so an auto-updater still building
        # `#nixos` can deploy across the rename.
        nixos = labs;
      };

      packages.x86_64-linux = {
        realtime = nixpkgs.legacyPackages.x86_64-linux.callPackage ./packages/realtime.nix { };
        site = nixpkgs.legacyPackages.x86_64-linux.callPackage ./packages/site.nix { };
        games = nixpkgs.legacyPackages.x86_64-linux.callPackage ./packages/games.nix { };
        noyaml = nixpkgs.legacyPackages.x86_64-linux.callPackage ./packages/noyaml.nix {
          inherit (inputs) noyaml;
        };
      };

      formatter.x86_64-linux = nixpkgs.legacyPackages.x86_64-linux.nixfmt;
    };
}
