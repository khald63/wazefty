module.exports = {
  apps: [
    {
      name: 'job-site',
      script: 'server.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env: {
        NODE_ENV: 'production'
      },
      error_file: './logs/err.log',
      out_file: './logs/out.log',
      log_date_format: 'YYYY-MM-DD HH:mm Z',
      max_restarts: 10,
      restart_delay: 4000
    }
  ]
};
