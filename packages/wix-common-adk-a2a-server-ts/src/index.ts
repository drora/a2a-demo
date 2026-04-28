/**
 * wix-common-adk-a2a-server-ts
 * 
 * Shared A2A protocol server for Google ADK TypeScript agents.
 * Provides a simple way to expose any LlmAgent as an A2A-compatible HTTP server.
 * 
 * This fills the gap until Google ships native A2A server support for TypeScript ADK.
 * 
 * NOTE: We use `any` types to avoid version conflicts in monorepo setups
 * where the consuming package has its own @google/adk installation.
 * The consumer is responsible for passing valid LlmAgent and InMemoryRunner instances.
 */

import express, { Express, Request, Response } from 'express';

// Use inline type to avoid version conflicts between @google/genai versions
interface ContentMessage {
  role: string;
  parts: Array<{ text: string }>;
}

/**
 * Configuration options for the A2A server
 */
export interface A2aServerConfig {
  /** The ADK LlmAgent to serve */
  agent: any;
  /** Application name for session management */
  appName: string;
  /** Port to listen on (default: 8000) */
  port?: number;
  /** Path to agent-card.json file (optional) */
  agentCardPath?: string;
  /** Custom fallback message when no response text */
  fallbackMessage?: string;
  /** Optional: pre-created InMemoryRunner (if not provided, one will be created dynamically) */
  runner?: any;
  /** Optional: InMemoryRunner class from @google/adk (required if runner not provided) */
  InMemoryRunner?: any;
}

/**
 * A2A Protocol server for Google ADK TypeScript agents.
 * 
 * Exposes the agent via:
 * - POST / - A2A JSON-RPC message/send endpoint
 * - GET /health - Health check
 * - GET /.well-known/agent-card.json - Agent card (if path provided)
 * - GET /agent-card - Agent info
 */
export class A2aServer {
  private readonly agent: any;
  private readonly appName: string;
  private readonly port: number;
  private readonly agentCardPath?: string;
  private readonly fallbackMessage: string;
  private readonly runner: any;
  private readonly app: Express;
  private server?: ReturnType<Express['listen']>;

  constructor(config: A2aServerConfig) {
    this.agent = config.agent;
    this.appName = config.appName;
    this.port = config.port ?? 8000;
    this.agentCardPath = config.agentCardPath;
    this.fallbackMessage = config.fallbackMessage ?? 'Agent response complete';

    // Use provided runner or create one dynamically
    if (config.runner) {
      this.runner = config.runner;
    } else if (config.InMemoryRunner) {
      this.runner = new config.InMemoryRunner({
        agent: this.agent,
        appName: this.appName,
      });
    } else {
      throw new Error('Either runner or InMemoryRunner class must be provided');
    }

    // Setup Express app
    this.app = express();
    this.setupRoutes();
  }

  /**
   * Setup all HTTP routes
   */
  private setupRoutes(): void {
    this.app.use(express.json());

    // A2A Protocol: Serve Agent Card at standard location
    if (this.agentCardPath) {
      this.app.get('/.well-known/agent-card.json', (req: Request, res: Response) => {
        try {
          const fs = require('fs');
          const agentCard = JSON.parse(fs.readFileSync(this.agentCardPath!, 'utf8'));
          res.json(agentCard);
        } catch (error: any) {
          res.status(404).json({ error: 'Agent card not found' });
        }
      });
    }

    // Health check endpoint
    this.app.get('/health', (req: Request, res: Response) => {
      res.json({ status: 'healthy', agent: this.agent.name });
    });

    // A2A Protocol: JSON-RPC endpoint at root URL
    // Routes incoming messages through the LLM so it can interpret and call tools
    this.app.post('/', async (req: Request, res: Response) => {
      try {
        const { jsonrpc, id, method, params } = req.body;
        const message = params?.message;
        const userText = message?.parts?.find((p: any) => p.kind === 'text')?.text || '';

        console.log(`[A2A] Received JSON-RPC request id=${id}: "${userText}"`);

        // Create Content object for the LLM
        const newMessage: ContentMessage = {
          role: 'user',
          parts: [{ text: userText }],
        };

        // Generate unique session/user IDs for this request (stateless - new session per request)
        const sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
        const userId = `user-${id || Date.now()}`;

        // Create a fresh session for this request (stateless A2A)
        await this.runner.sessionService.createSession({
          appName: this.appName,
          userId,
          sessionId,
          state: {},
        });

        console.log(`[A2A] Routing message to LLM agent (session: ${sessionId})`);

        // Run the agent through ADK Runner - LLM interprets message and calls tools
        const events: any[] = [];
        for await (const event of this.runner.runAsync({
          userId,
          sessionId,
          newMessage,
        })) {
          events.push(event);
          if (event.content) {
            console.log(`[A2A] Agent event: ${event.author} - ${JSON.stringify(event.content.parts?.slice(0, 1))}`);
          }
        }

        // Extract the final response from events
        const agentEvents = events.filter((e: any) => e.author === this.agent.name && e.content);
        const lastEvent = agentEvents[agentEvents.length - 1];

        // Collect all parts from the agent's response
        let responseText = '';
        let responseData: any = null;

        if (lastEvent?.content?.parts) {
          for (const part of lastEvent.content.parts) {
            if (part.text) {
              responseText += part.text;
            }
            // Check for function response data
            if (part.functionResponse) {
              responseData = part.functionResponse.response;
            }
          }
        }

        // Try to parse JSON from the response text
        if (!responseData && responseText) {
          try {
            // Look for JSON in the response
            const jsonMatch = responseText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
              responseData = JSON.parse(jsonMatch[0]);
            }
          } catch {
            // Response is plain text, not JSON
          }
        }

        console.log(`[A2A] Agent response: ${responseText.slice(0, 200)}...`);

        // Return in A2A JSON-RPC format
        res.json({
          jsonrpc: '2.0',
          id: id,
          result: {
            role: 'agent',
            parts: [
              ...(responseData ? [{
                data: responseData,
                metadata: { type: 'function_response' },
                kind: 'data',
              }] : []),
              {
                text: responseText || JSON.stringify(responseData) || this.fallbackMessage,
                kind: 'text',
              },
            ],
            messageId: `${this.appName}-${Date.now()}`,
            contextId: sessionId,
            kind: 'message',
          },
        });
      } catch (error: any) {
        console.error('[A2A] Error:', error);
        res.status(400).json({
          jsonrpc: '2.0',
          id: req.body?.id,
          error: {
            code: -32000,
            message: error.message,
          },
        });
      }
    });

    // Agent info endpoint
    this.app.get('/agent-card', (req: Request, res: Response) => {
      res.json({
        name: this.agent.name,
        description: this.agent.description,
        model: this.agent.model,
      });
    });
  }

  /**
   * Start the A2A server
   */
  start(): Promise<void> {
    return new Promise((resolve) => {
      this.server = this.app.listen(this.port, () => {
        console.log(`✅ ${this.agent.name} ready at http://localhost:${this.port}`);
        console.log(`💡 Messages are routed through the LLM (A2A protocol)`);
        resolve();
      });
    });
  }

  /**
   * Stop the A2A server
   */
  stop(): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.server) {
        resolve();
        return;
      }
      this.server.close((err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  /**
   * Get the Express app (for testing or custom routes)
   */
  getApp(): Express {
    return this.app;
  }
}

/**
 * Convenience function to create and start an A2A server.
 * 
 * @example
 * import { InMemoryRunner } from '@google/adk';
 * import { serveA2a } from 'wix-common-adk-a2a-server-ts';
 * 
 * const agent = new LlmAgent({ ... });
 * serveA2a(agent, {
 *   appName: 'my_agent',
 *   port: 8001,
 *   InMemoryRunner,
 * });
 */
export async function serveA2a(agent: any, options: Omit<A2aServerConfig, 'agent'>): Promise<A2aServer> {
  const server = new A2aServer({ agent, ...options });
  await server.start();
  return server;
}
