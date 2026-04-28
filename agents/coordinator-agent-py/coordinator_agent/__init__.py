"""Coordinator Agent - Mission planning orchestration via A2A protocol."""
import sys
import os

# Add parent directory to path for imports
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from agent import root_agent

__all__ = ['root_agent']

