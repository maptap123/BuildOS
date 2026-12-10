/** The builder's right side, kept for Fixer (draft a Proposal, show/hide by asking). Filled in by #21. */
export function FixerPanel() {
  return (
    <aside className="bg-white border-l border-[#dde2ea] p-5 flex flex-col gap-3" data-testid="builder-fixer">
      <div className="flex items-center gap-2.5">
        <span className="w-[34px] h-[34px] rounded-full bg-[#091b37] text-[#f2b900] font-bold flex items-center justify-center">F</span>
        <b className="text-[17px]">Fixer</b>
      </div>
      <p className="text-sm text-[#465462] leading-relaxed">
        Soon you’ll be able to ask Fixer to draft a Proposal from your photos, plans and an Estimate, or to show and hide things on this page.
      </p>
    </aside>
  )
}
