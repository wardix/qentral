module.exports = {
  apps: [
    {
      name: 'job-api-web',
      script: 'src/server.ts',
      interpreter: 'bun',
      exec_mode: 'fork',
      instances: 1,
      kill_timeout: 15000,
      autorestart: true,
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
      },
    },
    {
      name: 'job-worker',
      script: 'src/worker.ts',
      interpreter: 'bun',
      exec_mode: 'fork',
      instances: 2,
      kill_timeout: 30000,
      autorestart: true,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
