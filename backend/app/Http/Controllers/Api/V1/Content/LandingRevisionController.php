<?php

declare(strict_types=1);

namespace App\Http\Controllers\Api\V1\Content;

use App\Actions\Content\DeleteLandingRevision;
use App\Http\Controllers\Controller;
use App\Http\Requests\Content\ListLandingRevisionsRequest;
use App\Http\Resources\Content\LandingRevisionResource;
use App\Models\LandingPageRevision;
use App\Support\Auth\BrowserSession;
use App\Support\Http\RequestId;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

final class LandingRevisionController extends Controller
{
    public function index(ListLandingRevisionsRequest $request): JsonResponse
    {
        $rows = LandingPageRevision::query()->join('landing_pages', 'landing_pages.id', '=', 'landing_page_revisions.landing_page_id')
            ->where('landing_pages.id', 1)
            ->select(['landing_page_revisions.id', 'landing_page_revisions.draft_version', 'landing_page_revisions.published_at', 'landing_pages.published_revision_id'])
            ->orderByDesc('landing_page_revisions.id')->paginate(20);

        return response()->json([
            'data' => ['items' => $rows->getCollection()->map(fn ($row) => (new LandingRevisionResource($row))->resolve($request))->all(),
                'page' => $rows->currentPage(), 'last_page' => $rows->lastPage()],
            'meta' => ['request_id' => RequestId::get($request)],
        ])->header('Cache-Control', 'no-store')->header('X-Robots-Tag', 'noindex, nofollow');
    }

    public function delete(Request $request, string $revisionId, DeleteLandingRevision $delete): Response
    {
        $delete->handle((int) $request->user('web')->id, $request->session()->get(BrowserSession::AUTH_VERSION), (int) $revisionId, RequestId::get($request));

        return response()->noContent()->header('Cache-Control', 'no-store');
    }
}
