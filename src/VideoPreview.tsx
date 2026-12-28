// Supports youtu.be/<id> and youtube.com/watch?v=<id> / embed/<id> links.
function getYouTubeVideoId(href: string): string | null {
  try {
    const url = new URL(href)
    if (url.hostname === 'youtu.be') return url.pathname.slice(1) || null
    if (url.hostname === 'www.youtube.com' || url.hostname === 'youtube.com') {
      if (url.pathname === '/watch') return url.searchParams.get('v')
      if (url.pathname.startsWith('/embed/')) return url.pathname.slice('/embed/'.length) || null
    }
    return null
  } catch {
    return null
  }
}

export default function VideoPreview({ url, title }: { url: string; title: string }) {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return <p role="alert">Invalid video URL for {title}.</p>
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return <p role="alert">Invalid video URL for {title}.</p>
  }
  const videoId = getYouTubeVideoId(url)
  return (
    <a className="youtube-thumbnail-link" href={url} target="_blank" rel="noreferrer">
      {videoId && <img className="youtube-thumbnail" src={`https://img.youtube.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`} alt={`Video preview: ${title}`} loading="lazy" />}
      <span className="youtube-thumbnail-caption">Watch video</span>
    </a>
  )
}

