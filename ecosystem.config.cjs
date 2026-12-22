module.exports = {
  apps: [
    {
      name: "slp-app",
      script: "server/server.js",
      cwd: "/home/mrh123/data/Project-3/app",
      instances: 1,
      exec_mode: "fork",
      autorestart: true,
      max_memory_restart: "512M",
      out_file: "/home/mrh123/data/Project-3/logs/app-out.log",
      error_file: "/home/mrh123/data/Project-3/logs/app-error.log",
      merge_logs: true,
      env: {
        NODE_ENV: "production",
        ENV_FILE: "/home/mrh123/data/Project-3/config/.env"
      }
    }
  ]
};
