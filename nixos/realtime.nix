{ pkgs, ... }:
let
  realtime = pkgs.callPackage ../packages/realtime.nix { };
in
{
  systemd.services.labs-realtime = {
    description = "Labs game sessions, checkpoints, leaderboards and rooms";
    wantedBy = [ "multi-user.target" ];
    startLimitIntervalSec = 60;
    startLimitBurst = 5;
    serviceConfig = {
      Type = "simple";
      ExecStart = "${pkgs.nodejs_22}/bin/node --max-old-space-size=128 ${realtime}/lib/labs-realtime/server.mjs";
      DynamicUser = true;
      StateDirectory = "labs-realtime";
      StateDirectoryMode = "0700";
      UMask = "0077";
      NoNewPrivileges = true;
      ProtectSystem = "strict";
      ProtectHome = true;
      PrivateTmp = true;
      PrivateDevices = true;
      CapabilityBoundingSet = "";
      IPAddressDeny = "any";
      IPAddressAllow = "localhost";
      MemoryMax = "256M";
      CPUQuota = "75%";
      TasksMax = 32;
      LimitNOFILE = 1024;
      Restart = "on-failure";
      RestartSec = "5s";
      TimeoutStopSec = "10s";
    };
  };
}
