/**
 * Tests for Resource Agent calculations
 * Ensures resource management and calculations are accurate
 */
import { describe, it, expect, beforeEach, jest } from '@jest/globals';

// Import actual calculateResources function
const { calculateResources } = require('../dist/agent');

// Mock fetch for A2A communication tests
(global as any).fetch = jest.fn();

describe('ResourceAgent', () => {
  beforeEach(() => {
    // Reset mock
    ((global as any).fetch as jest.Mock).mockReset();
  });
  
  describe('Mars Mission Resource Calculations', () => {
    it('should calculate resources correctly for standard Mars mission', async () => {
      const trajectory = {
        destination: 'Mars',
        delta_v: 5.59,
        duration: 258.8,
        feasible: true
      };
      
      const result = await calculateResources(trajectory, 4, 5000);
      
      expect(result.feasible).toBe(true);
      expect(result.crew_size).toBe(4);
      expect(result.payload).toBe(5000);
      
      // Fuel: 5.59 * 100 = 559 kg
      expect(result.fuel_required).toBe(559);
      
      // Life support: 4 crew * 258.8 days * 2 kg/day = 2070.4 kg
      expect(result.life_support_mass).toBeCloseTo(2070, 0);
      
      // Total: 559 + 2070 + 5000 = 7629 kg
      expect(result.total_mass).toBeGreaterThan(7600);
      expect(result.constraints_met).toBe(true);
    });
  });
  
  describe('Input Validation', () => {
    it('should reject invalid crew size (0)', async () => {
      const trajectory = {
        destination: 'Mars',
        delta_v: 5.59,
        duration: 258.8
      };
      
      const result = await calculateResources(trajectory, 0, 5000);
      
      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Crew size must be between 1 and 100');
    });
    
    it('should reject invalid crew size (>100)', async () => {
      const trajectory = {
        destination: 'Mars',
        delta_v: 5.59,
        duration: 258.8
      };
      
      const result = await calculateResources(trajectory, 150, 5000);
      
      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Crew size must be between 1 and 100');
    });
    
    it('should reject payload below minimum', async () => {
      const trajectory = {
        destination: 'Mars',
        delta_v: 5.59,
        duration: 258.8
      };
      
      const result = await calculateResources(trajectory, 4, 50);
      
      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Payload must be between 100kg and 100000kg');
    });
    
    it('should reject payload above maximum', async () => {
      const trajectory = {
        destination: 'Mars',
        delta_v: 5.59,
        duration: 258.8
      };
      
      const result = await calculateResources(trajectory, 4, 150000);
      
      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Payload must be between 100kg and 100000kg');
    });
    
    it('should reject invalid trajectory (no delta_v)', async () => {
      const trajectory = {
        destination: 'Mars',
        duration: 258.8
      };
      
      const result = await calculateResources(trajectory, 4, 5000);
      
      expect(result.feasible).toBe(false);
      expect(result.error).toBe('Trajectory must have valid delta_v (positive number)');
    });
  });
});
