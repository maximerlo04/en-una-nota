const decode = (s) => 
    s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const cache = new Map()
const CACHE_MS = 60 * 60 / 1000

async function searchYoutube(q){
    const key = process.env.YOUTUBE_API_KEY
    if(!key) throw new Error('Falta la Key de youtube en el servidor')

    const cacheKey = q.toLowerCase() 
    const hit = cache.get(cacheKey)
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.results
    
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.search = new URLSearchParams({
        part: 'snippet',
        type: 'video',
        videoEmbeddable: 'true',   
        videoCategoryId: '10',
        order: 'viewCount',    
        maxResults: '5',
        q,
        key,
    })

    const res = await fetch(url)
    if(!res.ok) throw new Error('YouTube no respondió (¿se acabó la cuota del día?)')
    const data = await res.json()

    const results = data.items.map((i) => ({
        videoId: i.id.videoId,
        title: decode(i.snippet.title),
        channel: decode(i.snippet.channelTitle),
        thumb: i.snippet.thumbnails.default.url,
    }))

    cache.set(cacheKey, {at: Date.now(), results})
    return results
}

export {searchYoutube}