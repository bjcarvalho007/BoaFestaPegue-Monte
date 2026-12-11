self.addEventListener('push', function (event) {
  var payload = {
    title: 'Boa Festa · Nova Notificação',
    body: 'Você tem uma atualização no aplicativo Boa Festa.',
    tag: 'boa-festa-push-' + Date.now(),
    url: '/',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
  };

  if (event.data) {
    try {
      var parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.title === 'string' && parsed.title.trim()) {
          payload.title = parsed.title.trim();
        }
        if (typeof parsed.body === 'string' && parsed.body.trim()) {
          payload.body = parsed.body.trim();
        }
        if (typeof parsed.tag === 'string' && parsed.tag.trim()) {
          payload.tag = parsed.tag.trim();
        }
        if (typeof parsed.url === 'string' && parsed.url.trim()) {
          payload.url = parsed.url.trim();
        }
        if (typeof parsed.icon === 'string' && parsed.icon.trim()) {
          payload.icon = parsed.icon.trim();
        }
        if (typeof parsed.badge === 'string' && parsed.badge.trim()) {
          payload.badge = parsed.badge.trim();
        }
      }
    } catch (_err) {
      try {
        var text = event.data.text();
        if (text && text.trim()) {
          payload.body = text.trim();
        }
      } catch (_textErr) {
        // Ignore unparseable push payloads
      }
    }
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          if (clientList[i].visibilityState === 'visible') {
            // App tab is actively visible; foreground listener already handles toast + sound + alert
            return undefined;
          }
        }
        return self.registration.showNotification(payload.title, {
          body: payload.body,
          icon: payload.icon,
          badge: payload.badge,
          tag: payload.tag,
          renotify: true,
          vibrate: [140, 60, 180],
          data: { url: payload.url || '/' },
        });
      })
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var targetUrl = (event.notification.data && event.notification.data.url) || '/';

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(function (clientList) {
        for (var i = 0; i < clientList.length; i++) {
          var client = clientList[i];
          if ('focus' in client) {
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
