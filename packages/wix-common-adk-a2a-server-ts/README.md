# wix-common-adk-a2a-server-ts

Shared A2A protocol server for Google ADK TypeScript agents.

## Overview

This package provides a reusable HTTP server that exposes any Google ADK `LlmAgent` via the A2A JSON-RPC protocol. It fills the gap until Google ships native A2A server support for the TypeScript ADK.

## Features

- **A2A JSON-RPC endpoint** at `POST /` - Routes messages through the LLM agent
- **Health check** at `GET /health`
- **Agent card** at `GET /.well-known/agent-card.json` (optional)
- **Agent info** at `GET /agent-card`
- **Stateless sessions** - Each request creates a fresh session
- **LLM-driven tool invocation** - The LLM interprets messages and decides which tools to call

## Installation

```bash
yarn add wix-common-adk-a2a-server-ts
```

## Usage

```typescript
import { LlmAgent, FunctionTool, InMemoryRunner } from '@google/adk';
import { serveA2a } from 'wix-common-adk-a2a-server-ts';
import { z } from 'zod';

// Create your ADK agent
const agent = new LlmAgent({
  name: 'my_agent',
  model: 'gemini-2.0-flash-exp',
  description: 'My awesome agent',
  instruction: 'You help users with tasks.',
  tools: [
    new FunctionTool({
      name: 'doSomething',
      description: 'Does something useful',
      parameters: z.object({
        input: z.string().describe('The input'),
      }),
      execute: async (params) => {
        return { result: `Processed: ${params.input}` };
      },
    }),
  ],
});

// Start the A2A server
serveA2a(agent, {
  appName: 'my_agent',
  port: 8001,
  agentCardPath: 'agent-card.json', // optional
  InMemoryRunner, // Required: pass the class from @google/adk
});
```

## API

### `serveA2a(agent, options)`

Creates and starts an A2A server.

**Parameters:**
- `agent` - An ADK `LlmAgent` instance
- `options.appName` - Application name for session management
- `options.port` - Port to listen on (default: 8000)
- `options.agentCardPath` - Path to agent-card.json file (optional)
- `options.fallbackMessage` - Fallback response text (optional)
- `options.InMemoryRunner` - The `InMemoryRunner` class from `@google/adk`

**Returns:** `Promise<A2aServer>`

### `A2aServer` class

For more control, you can use the class directly:

```typescript
import { A2aServer } from 'wix-common-adk-a2a-server-ts';
import { InMemoryRunner } from '@google/adk';

const server = new A2aServer({
  agent: myAgent,
  appName: 'my_agent',
  port: 8001,
  InMemoryRunner,
});

await server.start();
// ... later
await server.stop();
```

## A2A Protocol

The server exposes a JSON-RPC endpoint that accepts A2A `message/send` requests:

```bash
curl -X POST http://localhost:8001 \
  -H 'Content-Type: application/json' \
  -d '{
    "jsonrpc": "2.0",
    "id": "1",
    "method": "message/send",
    "params": {
      "message": {
        "kind": "message",
        "role": "user",
        "parts": [{"kind": "text", "text": "Hello, agent!"}]
      }
    }
  }'
```

## Why This Package?

The Google ADK for TypeScript provides `LlmAgent` and tools, but doesn't include a built-in A2A server (unlike Python's `adk api_server --a2a`). This package bridges that gap by:

1. Creating an Express server with JSON-RPC endpoint
2. Using `InMemoryRunner` to route messages through the LLM
3. Handling session creation for stateless A2A requests
4. Formatting responses in A2A JSON-RPC format

## License

MIT

