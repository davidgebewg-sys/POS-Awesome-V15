<template>
	<v-alert
		v-if="visibleCandidates.length || (warning && warning !== dismissedWarning)"
		type="info"
		variant="tonal"
		closable
		:close-label="__('Hide saved carts')"
		data-test="restart-cart-recovery"
		@click:close="dismiss"
	>
		<strong>{{ __("Saved carts from a previous session") }}</strong>
		<div>
			{{
				__(
					"Recover a cart only after checking its customer and saved time. Your current sale must be empty.",
				)
			}}
		</div>
		<div v-if="warning">{{ warning }}</div>
		<div
			v-for="candidate in visibleCandidates"
			:key="candidate.key"
			class="d-flex flex-wrap align-center ga-2 mt-2"
		>
			<span>{{ candidate.snapshot.invoice.customer_name || candidate.snapshot.invoice.customer }}</span>
			<span>{{ new Date(candidate.snapshot.saved_at).toLocaleString() }}</span>
			<span>{{ candidate.snapshot.invoice.items.length }} {{ __("items") }}</span>
			<span v-if="candidate.snapshot.invoice.grand_total != null"
				>{{ candidate.snapshot.invoice.currency }} {{ candidate.snapshot.invoice.grand_total }}</span
			>
			<v-btn :disabled="busy || hasItems" size="small" @click="$emit('recover', candidate.key)">{{
				__("Recover cart")
			}}</v-btn>
		</div>
		<v-btn variant="text" size="small" :disabled="busy" @click="$emit('refresh')">{{
			__("Refresh saved carts")
		}}</v-btn>
	</v-alert>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import type { RestartCartCandidate } from "../../../utils/cartRecovery";
const props = defineProps<{
	candidates: RestartCartCandidate[];
	warning: string;
	busy: boolean;
	hasItems: boolean;
}>();
defineEmits<{ (event: "recover", key: string): void; (event: "refresh"): void }>();
const __ = window.__ || ((text: string) => text);

// Hiding never deletes the saved cart. The saved time is part of the ID, so a
// cart saved again later is offered again.
const STORAGE_KEY = "posa_hidden_saved_carts_v1";
const MAX_HIDDEN = 100;
const candidateId = (candidate: RestartCartCandidate) => `${candidate.key}@${candidate.snapshot.saved_at}`;
function readHidden(): string[] {
	try {
		const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
		return Array.isArray(stored) ? stored : [];
	} catch {
		return [];
	}
}
const hidden = ref(readHidden());
const dismissedWarning = ref("");
const visibleCandidates = computed(() =>
	props.candidates.filter((candidate) => !hidden.value.includes(candidateId(candidate))),
);
function dismiss() {
	hidden.value = [
		...new Set([...readHidden(), ...hidden.value, ...visibleCandidates.value.map(candidateId)]),
	].slice(-MAX_HIDDEN);
	dismissedWarning.value = props.warning;
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(hidden.value));
	} catch {
		// Storage is full: the notice stays hidden until the page reloads.
	}
}
</script>
