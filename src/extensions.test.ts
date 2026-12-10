import assert from "node:assert/strict";
import test from "node:test";
import {
	DEFAULT_PARENT_CHAIN_STRATEGY_ID,
	getAvailableParentChainStrategies,
	resolveParentChainStrategy,
} from "./extensions";
import { strategy as releasedStrategy } from "./parentChainStrategy/strategy";

test("public extensions expose only the single released parent-chain strategy", () => {
	const strategies = getAvailableParentChainStrategies();
	assert.equal(strategies.length, 1);
	assert.equal(strategies[0].id, DEFAULT_PARENT_CHAIN_STRATEGY_ID);
	assert.equal(DEFAULT_PARENT_CHAIN_STRATEGY_ID, releasedStrategy.id);
});

test("resolveParentChainStrategy falls back to the released strategy when omitted or unknown", () => {
	assert.equal(resolveParentChainStrategy().id, DEFAULT_PARENT_CHAIN_STRATEGY_ID);
	assert.equal(resolveParentChainStrategy("").id, DEFAULT_PARENT_CHAIN_STRATEGY_ID);
	assert.equal(resolveParentChainStrategy("nonexistent-experimental-strategy").id, DEFAULT_PARENT_CHAIN_STRATEGY_ID);
	assert.equal(resolveParentChainStrategy(releasedStrategy.id).id, DEFAULT_PARENT_CHAIN_STRATEGY_ID);
});
