/**
 * CTHR V2.1 — PostgreSQL Connection Pool & Socket Lifecycle Diagnostics
 *
 * Real-time structured telemetry for:
 * - Pool Lifecycle Events: 'connect', 'acquire', 'release', 'remove', 'error'
 * - Request Pipeline Tracing: Pre-Auth -> Checkout -> Query Execution -> Release
 * - Socket State & Disconnect Root-Cause Identification
 */

const metrics = {
  totalConnects: 0,
  totalAcquires: 0,
  totalReleases: 0,
  totalRemoves: 0,
  totalErrors: 0,
  transientErrors: 0,
  destroyedClients: 0,
  activeClients: 0,
  lastError: null,
  recentEvents: [],
  maxRecentEvents: 100,
};

let clientCounter = 0;
const clientMap = new WeakMap();

function logDiagnosticEvent(eventType, details = {}) {
  const event = {
    timestamp: new Date().toISOString(),
    event: eventType,
    ...details,
  };

  metrics.recentEvents.unshift(event);
  if (metrics.recentEvents.length > metrics.maxRecentEvents) {
    metrics.recentEvents.pop();
  }

  // Structured production log output
  const prefix = `[PG_POOL_DIAGNOSTIC] [${event.event}]`;
  if (eventType === "error" || details.isError) {
    console.error(prefix, JSON.stringify(event));
  } else if (process.env.DEBUG_PG_POOL === "true" || process.env.VERBOSE_LOGS === "true") {
    console.log(prefix, JSON.stringify(event));
  }
}

/**
 * Attaches structured listeners to a pg.Pool instance
 * @param {import('pg').Pool} pool
 * @param {object} [options]
 */
export function attachPoolDiagnostics(pool, options = {}) {
  if (!pool || pool._diagnosticAttached) return pool;
  pool._diagnosticAttached = true;

  const poolName = options.name || "PrimaryPgPool";

  // 1. Client Connected to Pool
  pool.on("connect", (client) => {
    clientCounter++;
    const clientId = `pg-client-${clientCounter}`;
    clientMap.set(client, {
      id: clientId,
      connectedAt: Date.now(),
      totalQueries: 0,
    });
    metrics.totalConnects++;

    logDiagnosticEvent("connect", {
      pool: poolName,
      clientId,
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    });

    // Attach individual client socket listeners if available
    if (client.connection && client.connection.stream) {
      const stream = client.connection.stream;
      stream.on("error", (err) => {
        logDiagnosticEvent("client_socket_error", {
          pool: poolName,
          clientId,
          errorCode: err?.code,
          errorMessage: err?.message,
          readyState: stream.readyState,
          isError: true,
        });
      });
      stream.on("close", (hadError) => {
        logDiagnosticEvent("client_socket_close", {
          pool: poolName,
          clientId,
          hadError: Boolean(hadError),
          readyState: stream.readyState,
        });
      });
      stream.on("end", () => {
        logDiagnosticEvent("client_socket_end", {
          pool: poolName,
          clientId,
          readyState: stream.readyState,
        });
      });
    }
  });

  // 2. Client Acquired (Checked out from Pool)
  pool.on("acquire", (client) => {
    metrics.totalAcquires++;
    metrics.activeClients++;
    const meta = clientMap.get(client) || { id: "unknown-client" };
    meta.acquiredAt = Date.now();

    logDiagnosticEvent("acquire", {
      pool: poolName,
      clientId: meta.id,
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
      activeClients: metrics.activeClients,
    });
  });

  // 3. Client Released back to Pool
  pool.on("release", (err, client) => {
    metrics.totalReleases++;
    metrics.activeClients = Math.max(0, metrics.activeClients - 1);
    const meta = clientMap.get(client) || { id: "unknown-client" };
    const holdDurationMs = meta.acquiredAt ? Date.now() - meta.acquiredAt : null;

    if (err) {
      metrics.destroyedClients++;
    }

    logDiagnosticEvent("release", {
      pool: poolName,
      clientId: meta.id,
      holdDurationMs,
      destroyed: Boolean(err),
      releaseError: err ? (err.message || String(err)) : null,
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
      activeClients: metrics.activeClients,
      isError: Boolean(err),
    });
  });

  // 4. Client Removed/Destroyed from Pool
  pool.on("remove", (client) => {
    metrics.totalRemoves++;
    const meta = clientMap.get(client) || { id: "unknown-client" };
    const lifespanMs = meta.connectedAt ? Date.now() - meta.connectedAt : null;

    logDiagnosticEvent("remove", {
      pool: poolName,
      clientId: meta.id,
      lifespanMs,
      totalQueriesExecuted: meta.totalQueries || 0,
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
    });
  });

  // 5. Idle Client Background Error
  pool.on("error", (err, client) => {
    metrics.totalErrors++;
    const meta = client ? clientMap.get(client) : null;
    const clientId = meta ? meta.id : "idle-untracked";

    metrics.lastError = {
      timestamp: new Date().toISOString(),
      clientId,
      code: err?.code || "UNKNOWN",
      message: err?.message,
    };

    logDiagnosticEvent("error", {
      pool: poolName,
      clientId,
      errorCode: err?.code || "UNKNOWN",
      errorMessage: err?.message,
      stack: err?.stack?.split("\n").slice(0, 3).join(" | "),
      totalCount: pool.totalCount,
      idleCount: pool.idleCount,
      waitingCount: pool.waitingCount,
      isError: true,
    });
  });

  return pool;
}

/**
 * Traced operation wrapper for granular stage timing and root-cause tracing
 * @template T
 * @param {string} operationName
 * @param {(client: import('pg').PoolClient, trace: object) => Promise<T>} fn
 * @param {object} poolContext
 * @returns {Promise<T>}
 */
export async function tracePoolOperation(operationName, fn, { pool, isTransientErrorFn, maxRetry = 3, backoff = [100, 250, 500] }) {
  const traceId = `trace-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const opStart = Date.now();
  let attempt = 0;

  while (true) {
    attempt++;
    const attemptStart = Date.now();
    let client = null;
    let stage = "ACQUIRE_CLIENT";

    try {
      logDiagnosticEvent("op_begin", {
        traceId,
        operationName,
        attempt,
        stage,
      });

      // Stage 1: Acquire client from pool
      client = await pool.connect();
      const meta = clientMap.get(client) || { id: "unknown-client" };
      stage = "EXECUTE_OPERATION";

      logDiagnosticEvent("op_acquired", {
        traceId,
        operationName,
        clientId: meta.id,
        attempt,
        acquireLatencyMs: Date.now() - attemptStart,
      });

      // Stage 2: Execute SQL / Business Logic
      if (meta) meta.totalQueries = (meta.totalQueries || 0) + 1;
      const result = await fn(client, { traceId, attempt, clientId: meta.id });

      // Stage 3: Normal Release
      stage = "RELEASE_CLIENT";
      client.release();
      client = null;

      logDiagnosticEvent("op_success", {
        traceId,
        operationName,
        clientId: meta.id,
        attempt,
        totalLatencyMs: Date.now() - opStart,
      });

      return result;
    } catch (err) {
      const isTransient = isTransientErrorFn ? isTransientErrorFn(err) : false;
      const meta = client ? clientMap.get(client) : null;
      const clientId = meta ? meta.id : null;

      if (isTransient) {
        metrics.transientErrors++;
      }

      logDiagnosticEvent("op_failure", {
        traceId,
        operationName,
        clientId,
        attempt,
        failureStage: stage,
        errorCode: err?.code || "UNKNOWN",
        errorMessage: err?.message,
        isTransient,
        willRetry: isTransient && attempt <= maxRetry,
        isError: true,
      });

      if (client) {
        try {
          // Permanently discard severed client from pool
          client.release(true);
        } catch {
          // ignore release error on dead socket
        }
        client = null;
      }

      if (isTransient && attempt <= maxRetry) {
        const delay = backoff[attempt - 1] || 300;
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      throw err;
    }
  }
}

/**
 * Returns current snapshot of pool diagnostic metrics
 */
export function getPoolDiagnosticMetrics(pool) {
  return {
    metrics: {
      ...metrics,
      currentPoolStats: pool
        ? {
            totalCount: pool.totalCount,
            idleCount: pool.idleCount,
            waitingCount: pool.waitingCount,
          }
        : null,
    },
  };
}
