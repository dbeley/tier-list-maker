{
  description = "Tier List Maker - a drag-and-drop tier list creator with image search";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs = { self, nixpkgs, flake-utils }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        pkgs = nixpkgs.legacyPackages.${system};
      in
      {
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            nodejs_22
            nodePackages.npm
          ];

          shellHook = ''
            echo "🔧 Tier List Maker dev shell"
            echo "  npm install     - install dependencies"
            echo "  npm run dev     - start dev server"
            echo "  npm run build   - build for production"
            echo "  npm run preview - preview production build"
            echo ""
          '';
        };

        packages.default = pkgs.stdenv.mkDerivation {
          pname = "tier-list-maker";
          version = "1.0.0";
          src = ./.;

          buildInputs = [ pkgs.nodejs_22 ];

          buildPhase = ''
            export HOME=$TMPDIR
            npm install
            npm run build
          '';

          installPhase = ''
            mkdir -p $out/share/tier-list-maker
            cp -r dist/* $out/share/tier-list-maker/
          '';
        };
      });
}
