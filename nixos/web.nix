# nginx serves labs.ghuntley.com and noyaml.com over plain http on port 80.
# Cloudflare terminates TLS at its edge (see tunnel.nix). LAN and Tailscale
# clients reach the labs site directly.
{
  lib,
  pkgs,
  inputs,
  ...
}:

let
  site = pkgs.callPackage ../packages/site.nix { };
  games = pkgs.callPackage ../packages/games.nix { };
  noyaml = pkgs.callPackage ../packages/noyaml.nix { inherit (inputs) noyaml; };
  quineRuntimes = pkgs.callPackage ../packages/quine-runtimes.nix { };

  # Every directory under games/ is a game, served at /games/<name>/.
  names = lib.concatStringsSep "|" (
    lib.attrNames (lib.filterAttrs (_: type: type == "directory") (builtins.readDir ../games))
  );

  # Caching. ETags already change on every deploy: NixOS's nginx derives
  # them from the Nix store path hash (mtimes in the store are all 1970),
  # and drops the meaningless Last-Modified. Cloudflare weakens them to
  # W/"..." when it compresses, which nginx still matches for 304s.
  #
  # Browsers: "no-cache" = keep a copy but revalidate every load, so a
  # cheap 304 normally and never a stale mix of old and new ES modules.
  # This also stops Cloudflare inventing a long browser max-age.
  # add_header without `always` skips errors, so 404s are not cached.
  staticConfig = ''
    add_header Cache-Control "public, no-cache";
    add_header Cloudflare-CDN-Cache-Control $cf_cdn_cache_control;
    # Relative Location headers: nginx only sees http from the tunnel.
    absolute_redirect off;
  '';
in
{
  services.nginx = {
    enable = true;
    recommendedGzipSettings = true;
    recommendedOptimisation = true;

    # Tunnel traffic arrives from cloudflared on localhost; log the real
    # visitor address instead. Only localhost is trusted, so LAN clients
    # cannot spoof the header.
    commonHttpConfig = ''
      set_real_ip_from 127.0.0.1;
      set_real_ip_from ::1;
      real_ip_header CF-Connecting-IP;

      map $http_upgrade $labs_connection {
        default upgrade;
        ""      close;
      }

      # Edge (Cloudflare) cache policy by response type. Cloudflare reads
      # Cloudflare-CDN-Cache-Control for its own cache and strips it before
      # the browser. HTML stays uncached at the edge so a deploy shows up
      # at once; other assets are cached briefly. stale-if-error keeps the
      # site up through tunnel/origin outages.
      map $sent_http_content_type $cf_cdn_cache_control {
        ~^text/html "no-store";
        default     "public, max-age=60, stale-while-revalidate=60, stale-if-error=86400";
      }
    '';

    virtualHosts.default = {
      default = true;
      root = site;
      extraConfig = staticConfig;
      locations."~ ^/sdk/.*\\.md$".extraConfig = "types { text/markdown md; }";
      locations."^~ /realtime/" = {
        proxyPass = "http://127.0.0.1:8787";
        extraConfig = ''
          proxy_http_version 1.1;
          proxy_set_header Upgrade $http_upgrade;
          proxy_set_header Connection $labs_connection;
          proxy_set_header Host $host;
          proxy_set_header X-Real-IP $remote_addr;
          proxy_set_header X-Forwarded-For $remote_addr;
          proxy_connect_timeout 2s;
          proxy_read_timeout 75s;
          proxy_send_timeout 75s;
          proxy_buffering off;
          proxy_cache off;
          client_max_body_size 4k;
          access_log off;
          proxy_hide_header Cache-Control;
          proxy_hide_header Cloudflare-CDN-Cache-Control;
          proxy_hide_header X-Content-Type-Options;
          add_header Cache-Control "no-store" always;
          add_header Cloudflare-CDN-Cache-Control "no-store" always;
          add_header X-Content-Type-Options "nosniff" always;
        '';
      };

      # Blood Ouroboros 9,502-language quine relay (/art/quine/).
      # COOP/COEP/CORP enable SharedArrayBuffer for bundled wasixcc Wasm guests (Lua, Brainfuck).
      # Use non-^~ prefix so asset regex locations below apply stronger caching tiers.
      # NixOS nginx computes ETags from the content-addressed Nix store path hash, so ETags
      # automatically rotate whenever any deployed file changes.
      locations."= /art/quine".return = "302 /art/quine/";
      locations."^~ /art/quine/guests/" = {
        alias = "${quineRuntimes}/guests/";
        extraConfig = ''
          etag on;
          add_header Cross-Origin-Opener-Policy "same-origin" always;
          add_header Cross-Origin-Embedder-Policy "require-corp" always;
          add_header Cross-Origin-Resource-Policy "same-origin" always;
          add_header Cache-Control "public, max-age=2592000, immutable";
          add_header Cloudflare-CDN-Cache-Control "public, max-age=2592000, immutable";
        '';
      };
      locations."^~ /art/quine/tools/" = {
        alias = "${quineRuntimes}/tools/";
        extraConfig = ''
          etag on;
          add_header Cross-Origin-Opener-Policy "same-origin" always;
          add_header Cross-Origin-Embedder-Policy "require-corp" always;
          add_header Cross-Origin-Resource-Policy "same-origin" always;
          add_header Cache-Control "public, max-age=86400, stale-while-revalidate=86400";
          add_header Cloudflare-CDN-Cache-Control "public, max-age=86400, stale-while-revalidate=86400";
        '';
      };
      locations."/art/quine/".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=300, stale-while-revalidate=86400";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=300, stale-while-revalidate=86400, stale-if-error=604800";
      '';
      locations."~ ^/art/quine/.*\\.(json|txt|blood|js|css|png|jpg|webp|svg)$".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=86400, stale-while-revalidate=86400, stale-if-error=604800";
      '';
      locations."~ ^/art/quine/.*\\.(mp4|wasm)$".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=604800, stale-while-revalidate=86400, stale-if-error=2592000";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=2592000, stale-while-revalidate=86400, stale-if-error=2592000";
        add_header Accept-Ranges "bytes";
      '';

      # Multiquine (mqc) — O(N) General Multiquine DSL Compiler & live 5-way Wasm Pentaquine (/art/multiquine/).
      # Reuses the immutable Blood Ouroboros Wasm guest runtimes in the Nix store via ^~ alias (zero duplicate blobs in git).
      locations."= /art/multiquine".return = "302 /art/multiquine/";
      locations."^~ /art/multiquine/runtimes/" = {
        alias = "${quineRuntimes}/guests/";
        extraConfig = ''
          etag on;
          add_header Cross-Origin-Opener-Policy "same-origin" always;
          add_header Cross-Origin-Embedder-Policy "require-corp" always;
          add_header Cross-Origin-Resource-Policy "same-origin" always;
          add_header Cache-Control "public, max-age=2592000, immutable";
          add_header Cloudflare-CDN-Cache-Control "public, max-age=2592000, immutable";
        '';
      };
      locations."/art/multiquine/".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=300, stale-while-revalidate=86400";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=300, stale-while-revalidate=86400, stale-if-error=604800";
      '';
      locations."~ ^/art/multiquine/.*\\.(json|txt|js|css|png|jpg|webp|svg)$".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=3600, stale-while-revalidate=86400, stale-if-error=604800";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=86400, stale-while-revalidate=86400, stale-if-error=604800";
      '';
      locations."~ ^/art/multiquine/.*\\.(mp4|wasm)$".extraConfig = ''
        etag on;
        add_header Cross-Origin-Opener-Policy "same-origin" always;
        add_header Cross-Origin-Embedder-Policy "require-corp" always;
        add_header Cross-Origin-Resource-Policy "same-origin" always;
        add_header Cache-Control "public, max-age=604800, stale-while-revalidate=86400, stale-if-error=2592000";
        add_header Cloudflare-CDN-Cache-Control "public, max-age=2592000, stale-while-revalidate=86400, stale-if-error=2592000";
        add_header Accept-Ranges "bytes";
      '';

      # Top-level alias for Multiquine at /multiquine/ (reusing /art/multiquine/ and Nix store runtimes, zero duplicate blobs).
      locations."= /multiquine".return = "302 /multiquine/";
      locations."^~ /multiquine/runtimes/" = {
        alias = "${quineRuntimes}/guests/";
        extraConfig = ''
          etag on;
          add_header Cross-Origin-Opener-Policy "same-origin" always;
          add_header Cross-Origin-Embedder-Policy "require-corp" always;
          add_header Cross-Origin-Resource-Policy "same-origin" always;
          add_header Cache-Control "public, max-age=2592000, immutable";
          add_header Cloudflare-CDN-Cache-Control "public, max-age=2592000, immutable";
        '';
      };
      locations."^~ /multiquine/" = {
        alias = "${site}/art/multiquine/";
        extraConfig = ''
          etag on;
          add_header Cross-Origin-Opener-Policy "same-origin" always;
          add_header Cross-Origin-Embedder-Policy "require-corp" always;
          add_header Cross-Origin-Resource-Policy "same-origin" always;
          add_header Accept-Ranges "bytes";
          add_header Cache-Control "public, max-age=300, stale-while-revalidate=86400";
          add_header Cloudflare-CDN-Cache-Control "public, max-age=300, stale-while-revalidate=86400, stale-if-error=604800";
        '';
      };

      # games/ (packages/games.nix). Redirects are 302s so browsers don't
      # cache them, and the explicit slash redirects pre-empt nginx's own
      # 301 for directories.
      locations."/games/".alias = "${games}/";
      locations."= /games".return = "302 /games/";
      locations."~ ^/games/(${names})$".return = "302 /games/$1/$is_args$args";
      # Old top-level game paths, subpath and query kept.
      locations."~ ^/(${names})(?:/([^\\r\\n]*))?$".return = "302 /games/$1/$2$is_args$args";
    };

    virtualHosts."noyaml.com" = {
      root = noyaml;
      extraConfig = staticConfig;
    };

    virtualHosts."www.noyaml.com".locations."/".return = "301 https://noyaml.com$request_uri";
  };

  # LAN and Tailscale only; the ISP uses CGNAT, so nothing reaches this
  # machine inbound from the internet anyway.
  networking.firewall.allowedTCPPorts = [ 80 ];
}
