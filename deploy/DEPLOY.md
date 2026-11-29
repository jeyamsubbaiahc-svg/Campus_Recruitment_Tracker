# IMS Campus Recruitment - Deployment Guide

## Overview
This guide covers deploying the IMS Campus Recruitment Pipeline Tracker to a production server.

## Prerequisites

### Server Requirements
- **OS**: Ubuntu 22.04+ / Debian 12+ / CentOS 9+ / RHEL 9+
- **Web Server**: Apache 2.4+ or Nginx 1.18+
- **PHP**: 8.1+ with extensions: `pdo_mysql`, `mbstring`, `json`, `openssl`, `curl`, `gd`, `zip`
- **Database**: MySQL 8.0+ / MariaDB 10.6+ (SQLite supported for development only)
- **SSL**: Valid TLS certificate (Let's Encrypt recommended)

### PHP Extensions Required
```bash
# Ubuntu/Debian
apt-get install php8.2 php8.2-pdo-mysql php8.2-mbstring php8.2-json php8.2-openssl php8.2-curl php8.2-gd php8.2-zip php8.2-xml

# CentOS/RHEL
dnf install php php-pdo php-mysqlnd php-mbstring php-json php-openssl php-curl php-gd php-zip php-xml
```

---

## Deployment Steps

### 1. Clone Repository
```bash
git clone <your-repo-url> /var/www/ims-recruitment
cd /var/www/ims-recruitment
```

### 2. Create Configuration
Copy the example config and edit with your settings:

```bash
cp config.php.example config.php
# Edit config.php with your database credentials, app settings, etc.
```

**Critical settings to configure:**
```php
// Database
define('DB_HOST', 'localhost');
define('DB_NAME', 'ims_recruitment');
define('DB_USER', 'ims_user');
define('DB_PASS', 'strong-random-password');

// Security (REQUIRED for production)
define('APP_URL', 'https://your-domain.com');
define('SESSION_SECURE', true);        // HTTPS only
define('SESSION_SAME_SITE', 'Lax');    // CSRF protection
define('CSRF_PROTECTION', true);

// Email (for notifications)
define('SMTP_HOST', 'smtp.yourprovider.com');
define('SMTP_PORT', 587);
define('SMTP_USER', 'noreply@your-domain.com');
define('SMTP_PASS', 'your-smtp-password');
define('EMAIL_ENABLED', true);

// AI Provider (optional)
define('AI_PROVIDER', 'mock');         // 'mock' or 'openai'
define('OPENAI_API_KEY', 'sk-...');    // If using OpenAI
```

### 3. Set Up Database
```bash
# Create database and user
mysql -u root -p <<EOF
CREATE DATABASE ims_recruitment CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'ims_user'@'localhost' IDENTIFIED BY 'strong-random-password';
GRANT ALL PRIVILEGES ON ims_recruitment.* TO 'ims_user'@'localhost';
FLUSH PRIVILEGES;
EOF

# Run installer
php tools/install.php
```

### 4. Set Permissions
```bash
# Web server user (www-data for Apache, nginx for Nginx)
chown -R www-data:www-data /var/www/ims-recruitment
chmod -R 755 /var/www/ims-recruitment
chmod -R 775 /var/www/ims-recruitment/public/uploads
chmod -R 775 /var/www/ims-recruitment/logs
chmod 600 /var/www/ims-recruitment/config.php
```

### 5. Configure Web Server

#### Apache (Recommended)
Create `/etc/apache2/sites-available/ims-recruitment.conf`:

```apache
<VirtualHost *:80>
    ServerName your-domain.com
    ServerAlias www.your-domain.com
    
    # Redirect HTTP to HTTPS
    Redirect permanent / https://your-domain.com/
</VirtualHost>

<VirtualHost *:443>
    ServerName your-domain.com
    ServerAlias www.your-domain.com
    
    DocumentRoot /var/www/ims-recruitment/public
    
    # SSL Configuration
    SSLEngine on
    SSLCertificateFile /etc/letsencrypt/live/your-domain.com/fullchain.pem
    SSLCertificateKeyFile /etc/letsencrypt/live/your-domain.com/privkey.pem
    
    # Security Headers
    Header always set X-Frame-Options "SAMEORIGIN"
    Header always set X-Content-Type-Options "nosniff"
    Header always set X-XSS-Protection "1; mode=block"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
    Header always set Strict-Transport-Security "max-age=31536000; includeSubDomains"
    
    # PHP Configuration
    <FilesMatch \.php$>
        SetHandler "proxy:unix:/run/php/php8.2-fpm.sock|fcgi://localhost"
    </FilesMatch>
    
    # Directory Settings
    <Directory /var/www/ims-recruitment/public>
        Options -Indexes +FollowSymLinks
        AllowOverride All
        Require all granted
        
        # SPA Fallback (if needed)
        # FallbackResource /index.php
    </Directory>
    
    # Block sensitive directories
    <Directory /var/www/ims-recruitment/lib>
        Require all denied
    </Directory>
    <Directory /var/www/ims-recruitment/database>
        Require all denied
    </Directory>
    <Directory /var/www/ims-recruitment/tools>
        Require all denied
    </Directory>
    <Directory /var/www/ims-recruitment/tests>
        Require all denied
    </Directory>
    <Directory /var/www/ims-recruitment/logs>
        Require all denied
    </Directory>
    
    # Uploads - no PHP execution
    <Directory /var/www/ims-recruitment/public/uploads>
        php_flag engine off
        <FilesMatch "\.php$">
            Require all denied
        </FilesMatch>
    </Directory>
    
    # Logging
    ErrorLog ${APACHE_LOG_DIR}/ims-recruitment-error.log
    CustomLog ${APACHE_LOG_DIR}/ims-recruitment-access.log combined
</VirtualHost>
```

Enable site and restart:
```bash
a2ensite ims-recruitment
a2enmod ssl rewrite headers proxy_fcgi setenvif
systemctl reload apache2
```

#### Nginx
Create `/etc/nginx/sites-available/ims-recruitment`:

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;
    return 301 https://$server_name$request_uri;
}

server {
    listen 443 ssl http2;
    server_name your-domain.com www.your-domain.com;
    
    root /var/www/ims-recruitment/public;
    index index.php;
    
    # SSL
    ssl_certificate /etc/letsencrypt/live/your-domain.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/your-domain.com/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    
    # Security Headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
    
    # Block sensitive directories
    location ~ ^/(lib|database|tools|tests|logs|vendor)/ {
        deny all;
        return 404;
    }
    
    location ~ /\. {
        deny all;
        return 404;
    }
    
    location ~ /config\.php$ {
        deny all;
        return 404;
    }
    
    # Uploads - no PHP execution
    location /uploads/ {
        location ~ \.php$ {
            deny all;
            return 404;
        }
    }
    
    # Main location
    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }
    
    # PHP handling
    location ~ \.php$ {
        fastcgi_pass unix:/run/php/php8.2-fpm.sock;
        fastcgi_param SCRIPT_FILENAME $document_root$fastcgi_script_name;
        include fastcgi_params;
        fastcgi_intercept_errors on;
    }
    
    # Static assets caching
    location ~* \.(css|js|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
    
    # Logging
    access_log /var/log/nginx/ims-recruitment-access.log;
    error_log /var/log/nginx/ims-recruitment-error.log;
}
```

Enable and restart:
```bash
ln -s /etc/nginx/sites-available/ims-recruitment /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

### 6. Set Up SSL (Let's Encrypt)
```bash
# Install certbot
apt-get install certbot python3-certbot-apache  # For Apache
# OR
apt-get install certbot python3-certbot-nginx   # For Nginx

# Obtain certificate
certbot --apache -d your-domain.com -d www.your-domain.com
# OR
certbot --nginx -d your-domain.com -d www.your-domain.com

# Auto-renewal (usually installed automatically)
systemctl enable certbot.timer
```

### 7. Seed Test Data (Optional)
```bash
php tools/seed.php
```

### 8. Verify Deployment
1. Visit `https://your-domain.com/login`
2. Login with:
   - Email: `admin@ims.local`
   - Password: `admin123`
3. **IMMEDIATELY change the admin password**
4. Go to Settings and configure all options
5. Test the application form at `https://your-domain.com/apply`

---

## Post-Deployment Checklist

- [ ] HTTPS works with valid certificate
- [ ] Admin password changed
- [ ] Email notifications work (test forgot password)
- [ ] File uploads work (test resume upload)
- [ ] Settings saved correctly
- [ ] Database backups configured
- [ ] Log rotation configured
- [ ] Monitoring/alerts set up
- [ ] Rate limiting verified
- [ ] CSRF protection active
- [ ] Secure cookies enabled (check browser dev tools)

---

## Maintenance

### Database Backups
```bash
# Daily backup script (/etc/cron.daily/ims-backup)
#!/bin/bash
DATE=$(date +%F_%H-%M)
mysqldump -u ims_user -p'password' ims_recruitment | gzip > /var/backups/ims_recruitment_$DATE.sql.gz
find /var/backups/ims_recruitment_* -mtime +30 -delete
```

### Log Rotation
Create `/etc/logrotate.d/ims-recruitment`:
```
/var/www/ims-recruitment/logs/*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    create 640 www-data www-data
}
```

### Updates
```bash
cd /var/www/ims-recruitment
git pull origin main
# Run any new migrations if needed
php tools/install.php  # Safe to re-run
systemctl reload apache2  # or nginx
```

---

## Troubleshooting

### Common Issues

**500 Internal Server Error**
- Check PHP error log: `/var/log/apache2/error.log` or `/var/log/nginx/error.log`
- Verify `config.php` has correct database credentials
- Check file permissions (especially `config.php`, `logs/`, `uploads/`)

**Database Connection Failed**
- Verify MySQL is running: `systemctl status mysql`
- Check credentials in `config.php`
- Test connection: `mysql -u ims_user -p ims_recruitment`

**File Uploads Fail**
- Check `upload_max_filesize` and `post_max_size` in `php.ini`
- Verify `public/uploads/` is writable by web server user
- Check nginx/apache client_max_body_size

**Session Issues**
- Verify `session.save_path` is writable
- Check `SESSION_SECURE` matches HTTPS usage
- Clear browser cookies

**CSRF Token Mismatch**
- Verify session is working
- Check `SESSION_SAME_SITE` setting
- Ensure cookies not blocked by browser

---

## Security Notes

1. **Never commit `config.php`** - It's in `.gitignore`
2. **Use strong passwords** for database and admin accounts
3. **Keep PHP and OS updated** with security patches
4. **Monitor logs** for suspicious activity
5. **Restrict database access** to localhost only
6. **Use a WAF** (ModSecurity, Cloudflare) for additional protection
7. **Regular backups** - test restore procedure

---

## Support

For issues, check:
- Application logs: `/var/www/ims-recruitment/logs/`
- Web server logs: `/var/log/apache2/` or `/var/log/nginx/`
- PHP-FPM logs: `/var/log/php8.2-fpm.log`