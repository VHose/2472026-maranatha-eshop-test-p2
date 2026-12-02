<script lang="ts">
	import { formatIDR } from '#lib/format.ts';
	import { admin, type AdminOrder } from '#lib/api.ts';

	let loggedIn = $state<boolean | null>(null);
	let password = $state('');
	let orders = $state<AdminOrder[]>([]);
	let error = $state('');
	let submittingId = $state<number | null>(null);

	async function load() {
		error = '';
		const ok = await admin.me();
		loggedIn = ok;
		if (ok) {
			orders = await admin.listPending();
		}
	}

	async function login(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		const ok = await admin.login(password);
		if (ok) {
			password = '';
			await load();
		} else {
			error = 'Password salah.';
		}
	}

	async function logout() {
		await admin.logout();
		loggedIn = false;
		orders = [];
	}

	async function decide(id: number, action: 'approve' | 'cancel') {
		submittingId = id;
		const result = await (action === 'approve' ? admin.approve(id) : admin.cancel(id));
		submittingId = null;
		if (result.ok) {
			orders = orders.filter((o) => o.id !== id);
		} else {
			error = 'Status order sudah berubah. Muat ulang.';
		}
	}

	$effect(() => {
		void load();
	});
</script>

<svelte:head>
	<title>Admin — Maranatha</title>
</svelte:head>

<h1 class="mb-4 text-xl font-semibold">Admin — Pesanan Pending</h1>

{#if loggedIn === null}
	<p class="text-neutral-500">Memuat…</p>
{:else if !loggedIn}
	<form onsubmit={login} class="max-w-sm space-y-3">
		<div>
			<label for="password" class="block text-sm">Password Admin</label>
			<input id="password" type="password" bind:value={password} required class="w-full rounded border border-neutral-300 px-3 py-2" />
		</div>
		{#if error}
			<p class="text-sm text-red-600">{error}</p>
		{/if}
		<button type="submit" class="w-full rounded bg-neutral-900 px-4 py-2 text-sm font-medium text-white">
			Masuk
		</button>
	</form>
{:else}
	<div class="mb-3 flex justify-end">
		<button type="button" onclick={logout} class="text-sm text-neutral-500 hover:underline">Logout admin</button>
	</div>
	{#if error}
		<p class="mb-2 text-sm text-red-600">{error}</p>
	{/if}
	{#if orders.length === 0}
		<p class="text-neutral-500">Tidak ada pesanan pending.</p>
	{:else}
		<div class="divide-y divide-neutral-200 rounded-lg border border-neutral-200">
			{#each orders as order (order.id)}
				<div class="p-4">
					<div class="flex items-center justify-between">
						<div>
							<p class="font-medium">
								{order.code}
								<span class="text-neutral-500">— {formatIDR(order.total)}</span>
							</p>
							<p class="text-sm text-neutral-600">{order.customerName} · {order.customerEmail}</p>
							<p class="text-sm text-neutral-500">{order.shippingAddress}</p>
							<p class="mt-1 text-sm">
								{#each order.items ?? [] as item (item.productName)}
									<span class="mr-2">{item.productName} × {item.qty}</span>
								{/each}
							</p>
						</div>
						<div class="flex gap-2">
							<button
								type="button"
								disabled={submittingId === order.id}
								onclick={() => decide(order.id, 'approve')}
								class="rounded bg-green-700 px-3 py-1.5 text-sm font-medium text-white disabled:opacity-50"
							>
								Approve
							</button>
							<button
								type="button"
								disabled={submittingId === order.id}
								onclick={() => decide(order.id, 'cancel')}
								class="rounded border border-red-300 px-3 py-1.5 text-sm font-medium text-red-700 disabled:opacity-50"
							>
								Cancel
							</button>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{/if}
{/if}
