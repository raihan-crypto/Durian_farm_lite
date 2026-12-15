<?php

namespace App\Http\Middleware;

use App\Services\WebLoginSessionService;
use App\Traits\ApiResponse;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureUserIsActive
{
    use ApiResponse;

    public function __construct(protected WebLoginSessionService $webSessions) {}

    /**
     * Block API access for deactivated accounts on all authenticated routes.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && ! $user->is_active) {
            $user->tokens()->delete();

            return response()->json([
                'success' => false,
                'error_code' => 'account_inactive',
                'message' => 'Akun Anda dinonaktifkan',
            ], 403)->withCookie($this->webSessions->forgetDailyCookie($request));
        }

        return $next($request);
    }
}
