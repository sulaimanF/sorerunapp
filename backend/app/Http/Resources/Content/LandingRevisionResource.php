<?php

declare(strict_types=1);

namespace App\Http\Resources\Content;

use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class LandingRevisionResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        return [
            'id' => (int) $this->id,
            'version' => $this->draft_version,
            'published_at' => $this->published_at->utc()->toIso8601ZuluString(),
            'active' => (int) $this->published_revision_id === (int) $this->id,
        ];
    }
}
