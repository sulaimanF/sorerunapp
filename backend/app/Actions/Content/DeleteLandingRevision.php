<?php

declare(strict_types=1);

namespace App\Actions\Content;

use App\Exceptions\ApiProblem;
use App\Models\LandingPageRevision;
use App\Services\Content\LandingContentAccess;
use Illuminate\Support\Facades\DB;

final class DeleteLandingRevision
{
    public function __construct(private LandingContentAccess $access) {}

    public function handle(int $actorId, int $sessionVersion, int $revisionId, string $requestId): void
    {
        DB::transaction(function () use ($actorId, $sessionVersion, $revisionId, $requestId): void {
            // The shared page lock serializes retention changes with publish, save and media deletion.
            $page = $this->access->lockPage($actorId, $sessionVersion);
            $revision = LandingPageRevision::query()->where('landing_page_id', $page->id)->whereKey($revisionId)->lockForUpdate()->firstOrFail();
            if ((int) $page->published_revision_id === (int) $revision->id) {
                throw new ApiProblem('ACTIVE_PUBLICATION_PROTECTED', 'Publikasi aktif tidak dapat dihapus. Terbitkan versi pengganti terlebih dahulu.', 409);
            }
            DB::table('landing_page_revision_media')->where('revision_id', $revision->id)->delete();
            // Deliberate retention action; ordinary model update/delete guards remain in place.
            DB::table('landing_page_revisions')->where('landing_page_id', $page->id)->where('id', $revision->id)->delete();
            $this->access->audit($actorId, 'content.revision_deleted', [
                'revision_id' => $revision->id, 'draft_version' => $revision->draft_version,
            ], $requestId);
        }, attempts: 3);
    }
}
