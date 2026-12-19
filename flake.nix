{
  description = "Geminova Firefox native MCP bridge";
  inputs.nixpkgs.url = "github:NixOS/nixpkgs/b6018f87da91d19d0ab4cf979885689b469cdd41";

  outputs = { self, nixpkgs }:
    let
      systems = [ "x86_64-linux" "aarch64-linux" ];
      forSystems = f: nixpkgs.lib.genAttrs systems (system: f (import nixpkgs { inherit system; }));
      package = pkgs: pkgs.stdenvNoCC.mkDerivation {
        pname = "geminova";
        version = "0.2.2";
        src = self;
        dontConfigure = true;
        dontBuild = true;
        installPhase = ''
          mkdir -p $out/lib/geminova $out/libexec $out/bin
          cp -r host $out/lib/geminova/host
          cat > $out/libexec/geminova-native <<SCRIPT
          #!${pkgs.runtimeShell}
          exec ${pkgs.nodejs_22}/bin/node $out/lib/geminova/host/native.cjs
          SCRIPT
          cat > $out/bin/geminova <<SCRIPT
          #!${pkgs.runtimeShell}
          export GEMINOVA_PACKAGE=$out
          export GEMINOVA_NIX_STORE=${pkgs.nix}/bin/nix-store
          exec ${pkgs.nodejs_22}/bin/node $out/lib/geminova/host/nix-cli.cjs "\$@"
          SCRIPT
          chmod +x $out/libexec/geminova-native $out/bin/geminova
        '';
      };
    in {
      lib.mkServerConfig = pkgs: servers:
        pkgs.writeText "geminova-servers.json" (builtins.toJSON { inherit servers; });
      packages = forSystems (pkgs: { default = package pkgs; geminova = package pkgs; });
      apps = forSystems (pkgs: {
        default = { type = "app"; program = "${package pkgs}/bin/geminova"; };
      });
      checks = forSystems (pkgs: {
        bridge = pkgs.runCommand "geminova-tests" { nativeBuildInputs = [ pkgs.nodejs_22 ]; } ''
          cp -r ${self} source
          chmod -R u+w source
          cd source
          node --test tests/*.test.cjs
          touch $out
        '';
      });
    };
}
