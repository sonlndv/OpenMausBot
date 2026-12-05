# Browser WebSocket delivery

A paired or signed-in direct browser uses a same-origin WebSocket on `/api/events`
for live updates; commands still use HTTP. A valid `hello` opens the feed.
A first socket that fails or spends three seconds visible and online without a
hello switches to server-sent events (SSE). After a working socket disconnects,
the browser reconnects from its last committed cursor; three consecutive failed
handshakes switch it to SSE for the rest of the page's lifetime.

Reload with `?liveTransport=sse` to select SSE explicitly. The standard loopback
hosts (`localhost`, `127.0.0.1` and `[::1]`) use SSE without attempting an
upgrade. Desktop and encrypted phone relay clients keep their existing transports.

Build and run the isolated browser check:

```sh
pnpm build
OMB_CDP_CHROME=/usr/bin/chromium node scripts/verify-websocket-browser.ts
```

The check pairs Chromium with a disposable fake-engine server serving `dist`,
using a `*.localhost` hostname to exercise a paired browser rather than the
standard loopback transport. It opens the root URL without a transport query
and sends `probe0`, `probe1`, and `probe2` through the real composer. It checks
a WebSocket reply, closes the socket during the second reply, and blocks socket
creation for the third reply to prove SSE fallback. Every prompt must appear
once in storage. Stored reply paragraphs must appear once and in order in the
rendered message.

Append `--serve` to leave that server running after the checks pass. Its printed
pairing link opens the app with WebSocket selected by default. Open **Socket
demo** and send `probe0`, `probe1`, or `probe2` for a scripted response. This fixture uses no real
provider credentials and cannot assess internet or company-network connectivity.
Stop the foreground process with Ctrl-C to remove its temporary data.

The server authorization, heartbeat and revocation check is separate:

```sh
OMB_CDP_CHROME=/usr/bin/chromium node scripts/verify-websocket-feed.ts
```
