/**
 * VUDO - Physarum Decision Network Types
 *
 * Type definitions for the Physarum polycephalum-inspired
 * distributed decision network visualization.
 *
 * "The system that knows what it is, becomes what it knows."
 */

// ═══════════════════════════════════════════════════════════════════════════
// CORE SIMULATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

export interface Vec3 {
    x: number;
    y: number;
    z: number;
}

export interface ResourceGradient {
    compute: number; // 0.0 - 1.0: Available WASM execution slots
    storage: number; // 0.0 - 1.0: Available storage capacity
    bandwidth: number; // 0.0 - 1.0: Network throughput
    freshness: number; // Timestamp of measurement
}

export interface VudoNode {
    id: string;
    position: Vec3;
    gradient: ResourceGradient;
    label: string;
    isActive: boolean;
    pulsePhase: number; // For animation
}

export interface Tube {
    id: string;
    sourceId: string;
    sinkId: string;
    thickness: number; // Murray's Law: proportional to flow^(1/3)
    flow: number; // Current data flow
    age: number; // Seconds since creation
}

export interface Plasmodium {
    tubes: Map<string, Tube>;
    nodes: Map<string, VudoNode>;
    cytoplasm: number; // Total "mass" in network
    time: number;
}

// ═══════════════════════════════════════════════════════════════════════════
// SIMULATION CONSTANTS
// ═══════════════════════════════════════════════════════════════════════════

export const SIMULATION_CONSTANTS = {
    DT: 0.016, // ~60 FPS
    TUBE_SCALE: 0.1, // Base tube thickness multiplier
    ADAPT_RATE: 2.0, // How fast tubes adapt
    PRUNE_THRESHOLD: 0.015, // Minimum thickness before pruning
    GROWTH_RATE: 0.08, // How fast new tubes grow
    DECAY_TAU: 30.0, // Gradient reliability decay (seconds)
    FLOW_RESISTANCE: 0.001, // Hagen-Poiseuille coefficient
    MIN_GRADIENT_FOR_GROWTH: 0.3, // Minimum gradient to trigger growth
} as const;

// ═══════════════════════════════════════════════════════════════════════════
// VISUALIZATION TYPES
// ═══════════════════════════════════════════════════════════════════════════

export interface VisualizationConfig {
    nodeBaseSize: number;
    nodeGlowIntensity: number;
    tubeSegments: number;
    tubeRadialSegments: number;
    particleCount: number;
    particleSpeed: number;
    cameraDistance: number;
    rotationSpeed: number;
}

export const DEFAULT_VIZ_CONFIG: VisualizationConfig = {
    nodeBaseSize: 0.3,
    nodeGlowIntensity: 2.0,
    tubeSegments: 32,
    tubeRadialSegments: 8,
    particleCount: 50,
    particleSpeed: 0.02,
    cameraDistance: 12,
    rotationSpeed: 0.0003,
};

// ═══════════════════════════════════════════════════════════════════════════
// COLOR PALETTE (VUDO Aesthetic)
// ═══════════════════════════════════════════════════════════════════════════

const LIGHT_COLORS = {
    // Primary mystical palette
    void: "#F8F7F2", // Ivory ground
    mycelium: "#0B1F44", // Navy nodes
    cytoplasm: "#7D6530", // Champagne ink
    substrate: "#F3EFE4", // Champagne wash

    // Gradient colors for resource types
    compute: "#B07A12", // Compute
    storage: "#2D5FB4", // Storage
    bandwidth: "#6A4FB0", // Bandwidth

    // UI accents
    glow: "#C9B37E",
    pulse: "#0B1F44",
    inactive: "#DDD3B8",

    // Tube flow visualization
    flowHigh: "#0B1F44",
    flowMedium: "#7D6530",
    flowLow: "#C9B37E",
};

const DARK_COLORS: typeof LIGHT_COLORS = {
    void: "#0B1F44",
    mycelium: "#F8F7F2",
    cytoplasm: "#D9C79A",
    substrate: "#1A3262",
    compute: "#E6C078",
    storage: "#93B5F0",
    bandwidth: "#BDABEE",
    glow: "#C9B37E",
    pulse: "#F8F7F2",
    inactive: "#3D5587",
    flowHigh: "#F8F7F2",
    flowMedium: "#D9C79A",
    flowLow: "#C9B37E",
};

/** Colours for the theme in force. three.js needs real values, so the scene is rebuilt when the theme changes. */
export const VUDO_COLORS = { ...LIGHT_COLORS };
export function setPhysarumColors(theme: "light" | "dark"): void {
    Object.assign(VUDO_COLORS, theme === "dark" ? DARK_COLORS : LIGHT_COLORS);
}

// ═══════════════════════════════════════════════════════════════════════════
// DEMO PRESETS
// ═══════════════════════════════════════════════════════════════════════════

export type DemoScenario =
    | "balanced" // All nodes have similar resources
    | "hotspot" // One node has high resources
    | "migration" // Resources shift over time
    | "failure" // A node goes offline
    | "growth"; // Network expanding

export interface DemoConfig {
    scenario: DemoScenario;
    nodeCount: number;
    initialConnectivity: number; // 0-1: how connected to start
    dynamicGradients: boolean;
    showLabels: boolean;
    showMetrics: boolean;
}

export const DEFAULT_DEMO_CONFIG: DemoConfig = {
    scenario: "balanced",
    nodeCount: 7,
    initialConnectivity: 0.6,
    dynamicGradients: true,
    showLabels: true,
    showMetrics: true,
};
