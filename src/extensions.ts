import type { App, SettingDefinitionItem } from "obsidian";
import type { SettingsHost } from "./host";
import type { ParentChainStrategy } from "./model/parentChainStrategy";
import { strategy as releasedStrategy } from "./parentChainStrategy/strategy";

export const DEFAULT_PARENT_CHAIN_STRATEGY_ID = releasedStrategy.id;

const PUBLIC_STRATEGIES: readonly ParentChainStrategy[] = [releasedStrategy];

/** Returns all parent-chain strategies registered in this build (public build contains only the released strategy). */
export function getAvailableParentChainStrategies(): readonly ParentChainStrategy[] {
	return PUBLIC_STRATEGIES;
}

/** Resolves a strategy by ID, falling back to the single released strategy when unknown or omitted. */
export function resolveParentChainStrategy(id?: string): ParentChainStrategy {
	if (!id) return releasedStrategy;
	return PUBLIC_STRATEGIES.find((strategy) => strategy.id === id) ?? releasedStrategy;
}

/** Optional build-time settings extension seam; no-op in public builds. */
export function getAdvancedSettingDefinitions(_app: App, _host: SettingsHost): SettingDefinitionItem[] {
	return [];
}
