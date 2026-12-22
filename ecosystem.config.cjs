module.exports = {
  apps: [
    {
      name: 'm5bot',
      script: 'src/index.js',
      node_args: '--disable-warning=ExperimentalWarning',
      autorestart: true,
      min_uptime: '20s',
      max_restarts: 20,
      restart_delay: 3000,
      max_memory_restart: '450M',
      time: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
}
