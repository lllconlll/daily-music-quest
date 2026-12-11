'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { createClient } from '@/lib/supabase/client'
import { CheckCircle2, Disc3, History, LogIn, LogOut, Music, Play, Sparkles } from 'lucide-react'

type Genre = {
  id: string
  slug: string
  name: string
  description?: string | null
}

type Track = {
  videoId: string
  title: string
  channelTitle: string
  thumbnailUrl: string
}

export default function HomePage() {
  const supabase = createClient()

  const [userEmail, setUserEmail] = useState<string | null>(null)
  const [genres, setGenres] = useState<Genre[]>([])
  const [selectedGenre, setSelectedGenre] = useState<string>('')
  const [tracks, setTracks] = useState<Track[]>([])
  const [activeTrack, setActiveTrack] = useState<Track | null>(null)
  const [listenedIds, setListenedIds] = useState<string[]>([])
  const [loadingGenres, setLoadingGenres] = useState<boolean>(true)
  const [loadingQuest, setLoadingQuest] = useState<boolean>(false)
  const [savingId, setSavingId] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  useEffect(() => {
    async function init() {
      setLoadingGenres(true)
      const {
        data: { user },
      } = await supabase.auth.getUser()
      setUserEmail(user?.email ?? null)

      const { data: genreRows, error } = await supabase
        .from('genres')
        .select('id, slug, name, description')
        .order('name', { ascending: true })

      if (!error && genreRows && genreRows.length > 0) {
        setGenres(genreRows)
        setSelectedGenre(genreRows[0].slug)
      } else if (error) {
        setStatusMessage('ジャンルの読み込みに失敗しました: ' + error.message)
      }

      if (user) {
        const { data: historyRows } = await supabase
          .from('listened_history')
          .select('video_id')
          .eq('user_id', user.id)

        if (historyRows) {
          setListenedIds(historyRows.map((r) => r.video_id))
        }
      }

      setLoadingGenres(false)
    }

    init()
  }, [supabase])

  async function handleGoogleLogin() {
    setStatusMessage(null)
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    })
    if (error) {
      setStatusMessage('ログインエラー: ' + error.message)
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    setUserEmail(null)
    setListenedIds([])
    setStatusMessage('ログアウトしました。')
  }

  async function fetchDailyQuest() {
    if (!selectedGenre) return
    setLoadingQuest(true)
    setStatusMessage(null)
    setActiveTrack(null)

    try {
      const res = await fetch('/api/daily-quest?genre=' + encodeURIComponent(selectedGenre))
      const data = await res.json()

      if (!res.ok) {
        setStatusMessage(data.error || 'ミッションの取得に失敗しました。')
        setTracks([])
      } else {
        const nextTracks: Track[] = data.tracks || []
        setTracks(nextTracks)
        if (nextTracks.length > 0) {
          setActiveTrack(nextTracks[0])
        } else {
          setStatusMessage('条件に合う未聴曲が見つかりませんでした。別のジャンルをお試しください。')
        }
      }
    } catch {
      setStatusMessage('通信エラーが発生しました。')
    } finally {
      setLoadingQuest(false)
    }
  }

  async function markAsListened(track: Track) {
    setSavingId(track.videoId)
    setStatusMessage(null)

    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user) {
      setListenedIds((prev) => (prev.includes(track.videoId) ? prev : [...prev, track.videoId]))
      setStatusMessage('今回のセッションで「聴いた」にマークしました。図鑑に永続保存するにはGoogleログインしてください。')
      setSavingId(null)
      return
    }

    const currentGenreObj = genres.find((g) => g.slug === selectedGenre)

    const { error } = await supabase.from('listened_history').upsert(
      {
        user_id: user.id,
        video_id: track.videoId,
        title: track.title,
        channel_title: track.channelTitle,
        thumbnail_url: track.thumbnailUrl,
        genre_id: currentGenreObj?.id ?? null,
      },
      { onConflict: 'user_id,video_id' }
    )

    if (error) {
      setStatusMessage('保存に失敗しました: ' + error.message)
    } else {
      setListenedIds((prev) => (prev.includes(track.videoId) ? prev : [...prev, track.videoId]))
      setStatusMessage(`「${track.title}」を聴いた曲図鑑に保存しました！`)
    }

    setSavingId(null)
  }

  const completedCount = tracks.filter((t) => listenedIds.includes(t.videoId)).length

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-2.5">
            <Disc3 className="h-7 w-7 text-emerald-400" />
            <div>
              <h1 className="text-lg font-bold tracking-tight">musicoll.</h1>
              <p className="text-xs text-slate-400">毎日3曲の新しい音楽ミッション</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/history"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-sm font-medium text-slate-200 transition hover:bg-slate-700"
            >
              <History className="h-4 w-4 text-emerald-400" />
              聴いた曲図鑑
            </Link>

            {userEmail ? (
              <div className="flex items-center gap-2">
                <span className="hidden text-xs text-slate-300 sm:inline">{userEmail}</span>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-300 transition hover:bg-slate-800"
                >
                  <LogOut className="h-4 w-4" />
                  ログアウト
                </button>
              </div>
            ) : (
              <button
                onClick={handleGoogleLogin}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400"
              >
                <LogIn className="h-4 w-4" />
                Googleログイン
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-8">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Music className="h-5 w-5 text-emerald-400" />
              <h2 className="text-base font-semibold">1. ジャンルを選んでミッション開始</h2>
            </div>
            {tracks.length > 0 && (
              <span className="rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300">
                達成度: {completedCount} / {tracks.length} 曲
              </span>
            )}
          </div>

          {loadingGenres ? (
            <p className="text-sm text-slate-400">ジャンルを読み込み中...</p>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <select
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
              >
                {genres.map((genre) => (
                  <option key={genre.id} value={genre.slug}>
                    {genre.name}
                  </option>
                ))}
              </select>

              <button
                onClick={fetchDailyQuest}
                disabled={loadingQuest || !selectedGenre}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" />
                {loadingQuest ? '選曲中...' : '今日の3曲を取得'}
              </button>
            </div>
          )}

          {statusMessage && (
            <p className="mt-4 rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-2.5 text-sm text-slate-200">
              {statusMessage}
            </p>
          )}
        </section>

        {activeTrack && (
          <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6">
            <h2 className="mb-3 text-base font-semibold">再生中: {activeTrack.title}</h2>
            <div className="aspect-video w-full overflow-hidden rounded-xl border border-slate-800 bg-black">
              <iframe
                key={activeTrack.videoId}
                src={`https://www.youtube.com/embed/${activeTrack.videoId}?autoplay=1`}
                title={activeTrack.title}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          </section>
        )}

        {tracks.length > 0 && (
          <section className="space-y-4">
            <h2 className="text-base font-semibold">2. 今日のミッション（3曲）</h2>
            <div className="grid gap-4 md:grid-cols-3">
              {tracks.map((track, idx) => {
                const isListened = listenedIds.includes(track.videoId)
                return (
                  <div
                    key={track.videoId}
                    className="flex flex-col justify-between rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
                  >
                    <div>
                      <div className="relative mb-3 aspect-video overflow-hidden rounded-xl bg-slate-950">
                        <img
                          src={track.thumbnailUrl}
                          alt={track.title}
                          className="h-full w-full object-cover"
                        />
                        <span className="absolute left-2 top-2 rounded-md bg-slate-950/80 px-2 py-0.5 text-xs font-semibold text-emerald-300">
                          #{idx + 1}
                        </span>
                      </div>
                      <h3 className="line-clamp-2 text-sm font-semibold text-slate-100">
                        {track.title}
                      </h3>
                      <p className="mt-1 line-clamp-1 text-xs text-slate-400">
                        {track.channelTitle}
                      </p>
                    </div>

                    <div className="mt-4 flex items-center gap-2">
                      <button
                        onClick={() => setActiveTrack(track)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-100 transition hover:bg-slate-700"
                      >
                        <Play className="h-3.5 w-3.5 text-emerald-400" />
                        再生
                      </button>

                      <button
                        onClick={() => markAsListened(track)}
                        disabled={isListened || savingId === track.videoId}
                        className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                          isListened
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400 disabled:opacity-50'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        {isListened
                          ? '聴いた済み'
                          : savingId === track.videoId
                          ? '保存中...'
                          : '聴いた！'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}