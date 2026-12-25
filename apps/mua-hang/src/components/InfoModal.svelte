<script>
  let { modal, onClose } = $props();
</script>

{#if modal.open}
  <!-- svelte-ignore a11y_click_events_have_key_events a11y_no_static_element_interactions -->
  <div class="modal-backdrop" role="dialog" aria-modal="true" onclick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div class="modal-card">
      <div class="modal-title">{modal.title}</div>
      <div class="modal-body">{modal.body}</div>
      {#if modal.detail}
        <div class="modal-detail">{modal.detail}</div>
      {/if}
      <button type="button" class="modal-ok" onclick={onClose}>Đóng</button>
    </div>
  </div>
{/if}
