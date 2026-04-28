/**
 * Trajectory Agent - Using REAL Google ADK for TypeScript with HTTP server for A2A
 * Source: https://github.com/google/adk-js
 * 
 * Calculates optimal space trajectories using Hohmann transfer orbital mechanics.
 * 
 * Uses wix-common-adk-a2a-server-ts for A2A protocol handling.
 */
import { LlmAgent, FunctionTool, InMemoryRunner } from '@google/adk';
import { z } from 'zod';
import { serveA2a } from 'wix-common-adk-a2a-server-ts';
import { calculateTrajectory, optimizeForDeltaV, getTrajectoryVisualization } from './tools';

// Create the ADK agent using Google ADK
const rootAgent = new LlmAgent({
  name: 'trajectory_agent',
  model: process.env.LLM_MODEL || 'gemini-2.0-flash',
  description: 'Calculates optimal space trajectories using orbital mechanics',
  instruction:
    'You are a trajectory calculation agent. You MUST call exactly one tool per request and return its result.\n\n' +
    'Tool selection:\n' +
    '- Request contains VISUALIZATION keyword → getTrajectoryVisualization\n' +
    '  - If request ALSO contains OPTIMIZED keyword → set optimized=true\n' +
    '- Request mentions optimize/constrain/limit delta-v → optimizeForDeltaV\n' +
    '- Otherwise → calculateTrajectory\n\n' +
    'STRICT RULES:\n' +
    '- Call exactly ONE tool, then return its output as-is\n' +
    '- NEVER generate SVG, XML, or HTML markup in your response\n' +
    '- NEVER create diagrams or visualizations as text\n' +
    '- For visualization requests, return only the file_path from the tool result',
  tools: [
    new FunctionTool({
      name: 'calculateTrajectory',
      description: 'Calculate optimal Hohmann transfer trajectory to a destination planet. Automatically finds the next optimal launch window based on planetary alignment (synodic periods). Returns delta-v requirements, transfer duration, feasibility, and the optimal launch date.',
      parameters: z.object({
        destination: z.string().describe('Target destination: Mercury, Venus, Moon, Mars, Jupiter, Saturn, Alpha Centauri, or Proxima Centauri'),
        earliestLaunchDate: z.string().optional().describe('The earliest possible launch date in YYYY-MM-DD format. The tool will find the next optimal launch window ON OR AFTER this date based on planetary alignment. If not provided, defaults to today.'),
        maxDeltaV: z.number().optional().default(0).describe('Optional maximum delta-v constraint in km/s. 0 means no constraint'),
      }),
      execute: async (input) => {
        const earliestDate = input.earliestLaunchDate || new Date().toISOString().split('T')[0];
        return calculateTrajectory(input.destination, earliestDate, input.maxDeltaV || 0);
      },
    }),
    new FunctionTool({
      name: 'optimizeForDeltaV',
      description: 'Optimize a trajectory to meet a specific delta-v constraint. Use when fuel is limited.',
      parameters: z.object({
        destination: z.string().describe('Target destination planet'),
        maxDeltaV: z.number().describe('Maximum allowed delta-v in km/s'),
      }),
      execute: async (input) => {
        return optimizeForDeltaV(input.destination, input.maxDeltaV);
      },
    }),
    new FunctionTool({
      name: 'getTrajectoryVisualization',
      description: 'VISUALIZATION TOOL - Use this when asked to show, visualize, draw, or display a trajectory. Generates an SVG diagram saved to a file. Returns file_path to open in browser. Set optimized=true when the request mentions OPTIMIZED to show gravity-assist trajectory.',
      parameters: z.object({
        destination: z.string().describe('Target destination: Mercury, Venus, Moon, Mars, Jupiter, Saturn'),
        earliestLaunchDate: z.string().optional().describe('Optional earliest launch date in YYYY-MM-DD format'),
        optimized: z.boolean().optional().default(false).describe('If true, generate a gravity-assist trajectory visualization showing flyby slingshot instead of direct Hohmann transfer'),
      }),
      execute: async (input) => {
        return getTrajectoryVisualization(input.destination, input.earliestLaunchDate, input.optimized);
      },
    }),
  ],
});

// Start A2A server when running directly (not when imported by tests)
if (require.main === module) {
  console.log('🚀 Trajectory Agent (Google ADK TypeScript) starting...');
  console.log('📦 Using: @google/adk + wix-common-adk-a2a-server-ts');
  console.log('');
  console.log('🛰️ Available destinations:');
  console.log('   Solar System: Mercury, Venus, Earth, Moon, Mars, Jupiter, Saturn');
  console.log('   Interstellar: Alpha Centauri, Proxima Centauri');
  console.log('');

  serveA2a(rootAgent, {
    appName: 'trajectory_agent',
    port: 8001,
    agentCardPath: 'agent-card.json',
    fallbackMessage: 'Trajectory calculation complete',
    InMemoryRunner,
  });
}

export { rootAgent, calculateTrajectory, optimizeForDeltaV, getTrajectoryVisualization };
