import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer, type Socket } from 'node:net';
import type { ApiConfig } from '../config/env.js';
import { RedisService } from './redis.service.js';

test('unresponsive Redis cannot block startup or readiness; connection is released after timeout', { timeout: 15000 }, async () => {
  const sockets = new Set<Socket>();
  let acceptHandshake = false;
  const server = createServer(socket => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    let input = '';
    socket.on('data', data => {
      input += data.toString();
      // Redis v5 sends pipelined CLIENT SETINFO commands during its handshake.
      while (acceptHandshake && input.includes('\r\n')) {
        const frame = /^\*4\r\n(?:\$\d+\r\n[^\r]*\r\n){4}/.exec(input);
        if (!frame) break;
        socket.write('+OK\r\n');
        input = input.slice(frame[0].length);
      }
    });
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const redis = new RedisService({ backend: { redisEnabled: true, redisUrl: `redis://127.0.0.1:${address.port}` } } as ApiConfig);
  try {
    await assert.rejects(() => redis.connect());
    assert.equal(redis.isOpen, false);
    acceptHandshake = true;
    await redis.connect();
    await assert.rejects(() => redis.ping());
  } finally {
    await redis.disconnect();
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});
