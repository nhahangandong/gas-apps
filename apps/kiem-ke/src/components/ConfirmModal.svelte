<script lang="ts">
  interface Props {
    open: boolean;
    title: string;
    body: string;
    detail?: string;
    onClose: () => void;
  }

  let { open, title, body, detail = "", onClose }: Props = $props();
</script>

{#if open}
  <div
    class="modal-backdrop"
    role="dialog"
    aria-modal="true"
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div class="modal-card">
      <div class="modal-title">{title}</div>
      <div class="modal-body">{body}</div>
      {#if detail}
        <div class="modal-detail">{detail}</div>
      {/if}
      <button type="button" class="modal-ok" onclick={onClose}>Đã hiểu</button>
    </div>
  </div>
{/if}
