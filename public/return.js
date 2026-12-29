const backLink=document.createElement('a')
backLink.href='/#/'
backLink.textContent='‹ Home'
backLink.style.cssText='position:fixed;left:8px;top:7px;z-index:99999;padding:7px 12px;border-radius:18px;background:#292934;color:white;font:14px system-ui;text-decoration:none'
document.body.append(backLink)
