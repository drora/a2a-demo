/**
 * Resource Agent - Using REAL Google ADK for TypeScript with HTTP server for A2A
 * Source: https://github.com/google/adk-js
 * 
 * Manages mission resources and constraints. Can negotiate with Trajectory Agent via A2A.
 * 
 * Uses wix-common-adk-a2a-server-ts for A2A protocol handling.
 */
import { LlmAgent, FunctionTool, InMemoryRunner } from '@google/adk';
import { z } from 'zod';
import { serveA2a } from 'wix-common-adk-a2a-server-ts';
import { calculateResources } from './tools';

// Create the ADK agent using Google ADK
const rootAgent = new LlmAgent({
  name: 'resource_agent',
  model: process.env.LLM_MODEL || 'gemini-2.0-flash',
  description: 'Manages mission resources and constraints',
  instruction: 
    'You are a resource calculation agent for space missions. ' +
    'When given trajectory data and mission parameters, use the calculateResources tool. ' +
    'Always call a tool - do not ask clarifying questions.\n\n' +
    'IMPORTANT - CHECK_ONLY mode:\n' +
    'If the request contains "CHECK_ONLY", set skipNegotiation=true in the tool call.\n' +
    'This performs a feasibility check WITHOUT triggering A2A negotiation.\n' +
    'When reporting CHECK_ONLY results, you MUST include ALL fields from the tool response:\n' +
    '- feasible, fuel_required, max_delta_v_for_feasibility, negotiation_needed\n' +
    'The max_delta_v_for_feasibility value is CRITICAL - the caller needs it to optimize.\n\n' +
    'IMPORTANT - Full mode (no CHECK_ONLY):\n' +
    'If the result contains a "negotiation" field, report the full negotiation story:\n' +
    '1. Why negotiation was triggered (fuel exceeded capacity)\n' +
    '2. What optimization was performed (original vs optimized Δv)\n' +
    '3. How it affected the mission (fuel reduction, duration increase, final feasibility)\n' +
    'Include the negotiation.summary in your response.\n\n' +
    'When reporting results, ONLY state the numbers (fuel, life support, mass, feasibility).\n' +
    'Do NOT add commentary like "no negotiation was required" - the caller handles that context.',
  tools: [
    new FunctionTool({
      name: 'calculateResources',
      description: 'Calculate mission resource requirements including fuel, life support mass, and total mass based on trajectory data. Set skipNegotiation=true when message contains CHECK_ONLY to only check feasibility without A2A negotiation.',
      parameters: z.object({
        trajectory: z.object({
          destination: z.string().describe('Target destination planet'),
          delta_v: z.number().describe('Required delta-v in km/s'),
          duration: z.number().describe('Mission duration in days'),
          launch_date: z.string().optional().describe('Launch date'),
          feasible: z.boolean().optional().describe('Whether trajectory is feasible'),
        }).describe('Trajectory data from the Trajectory Agent'),
        crew_size: z.number().min(1).max(100).describe('Number of crew members (1-100)'),
        payload: z.number().describe('Payload mass in kg'),
        skipNegotiation: z.boolean().optional().default(false).describe('If true, only check feasibility without A2A negotiation. Set to true when CHECK_ONLY is in the request.'),
      }),
      execute: async (input) => {
        return calculateResources(input.trajectory, input.crew_size, input.payload, false, input.skipNegotiation);
      }
    })
  ]
});

// Start A2A server when running directly (not when imported by tests)
if (require.main === module) {
  console.log('🚀 Resource Agent (Google ADK TypeScript) starting...');
  console.log('📦 Using: @google/adk + wix-common-adk-a2a-server-ts');
  console.log('🔗 A2A negotiation: Trajectory Agent (TypeScript) at http://localhost:8001');
  console.log('');

  serveA2a(rootAgent, {
    appName: 'resource_agent',
    port: 8002,
    agentCardPath: 'agent-card.json',
    fallbackMessage: 'Resource calculation complete',
    InMemoryRunner,
  });
}

export { rootAgent, calculateResources };
