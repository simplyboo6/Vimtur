import FS from 'fs';
import Path from 'path';

import type { DeletedMedia } from '@vimtur/common';
import { expect } from 'chai';
import { describe, it } from 'mocha';

import {
  ApiClient,
  type ApiServer,
  assertOk,
  assertStatus,
  createVideo,
  detail,
  expectScanPending,
  runTaskAndWait,
  startServer,
  subset,
} from './harness';

// Pins the probed-container import path end to end: the extension gate maps
// RealMedia to `video` and ffprobe/ffmpeg read the container from content,
// without which the file is only a per-file index error.
describe('Import formats API', () => {
  let server: ApiServer;
  let client: ApiClient;
  let clipHash: string;

  const hashFor = async (needle: string): Promise<string> => {
    const hashes = await subset(client, { path: { likeAny: [needle] } });
    expect(hashes, `media matching ${needle}`).to.have.lengthOf(1);
    return hashes[0];
  };

  const fetchText = async (path: string): Promise<{ status: number; body: string; contentType: string | null }> => {
    const response = await fetch(`${server.baseUrl}${path}`);
    return { status: response.status, body: await response.text(), contentType: response.headers.get('content-type') };
  };

  before(async () => {
    server = await startServer();
    client = new ApiClient(server.baseUrl);

    await createVideo(server.libraryPath, 'clip.rm');
    // A different size keeps this fixture's content hash distinct from clip.rm.
    await createVideo(server.libraryPath, 'doomed.rm', { size: 160 });
    // An unsupported extension must stay out of the library without failing INDEX.
    FS.writeFileSync(Path.join(server.libraryPath, 'notes.txt'), 'not media');
    await runTaskAndWait(client, 'AUTO-IMPORT');

    clipHash = await hashFor('clip');
  });

  after(async () => {
    await server?.stop();
  });

  it('keeps unsupported extensions out of the scan', async () => {
    // A .txt is absent from the library even when getType accepts it (INDEX
    // swallows the probe failure and writes no row), so the extension gate is
    // read at the SCAN boundary: an accepted extension would list notes.txt here.
    await runTaskAndWait(client, 'SCAN');
    await expectScanPending(client, 0, 0);
  });

  it('indexes RealMedia as a video with probed metadata', async () => {
    const media = await detail(client, clipHash);

    expect(media.type).to.equal('video');
    // ffmpeg's RealMedia muxer defaults to RealVideo 1.0 for a .rm target.
    expect(media.metadata?.codec).to.equal('rv10');
    expect(media.metadata?.width).to.equal(128);
    expect(media.metadata?.height).to.equal(128);
    // RealMedia timestamps are coarse, so the ceil'd length is 2 or 3.
    expect(media.metadata?.length).to.be.within(2, 3);
  });

  it('serves a master playlist with the native quality', async () => {
    const response = await fetchText(`/api/images/${clipHash}/stream/index.m3u8`);

    expect(response.status).to.equal(200);
    expect(response.contentType).to.equal('application/vnd.apple.mpegurl');
    // 128x128 has no configured stream quality at or below its size, so the
    // master falls back to the native height.
    expect(response.body).to.include('RESOLUTION=128x128');
  });

  it('serves a VOD media playlist with one whole-file segment', async () => {
    const response = await fetchText(`/api/images/${clipHash}/stream/128/index.m3u8`);

    expect(response.status).to.equal(200);
    expect(response.contentType).to.equal('application/vnd.apple.mpegurl');
    expect(response.body).to.include('#EXT-X-PLAYLIST-TYPE:VOD');
    expect(response.body.trim().endsWith('#EXT-X-ENDLIST')).to.equal(true);
    const segmentLines = response.body.split('\n').filter((line) => line.startsWith('data.ts?start=0&end='));
    expect(segmentLines, 'whole-file segment lines').to.have.lengthOf(1);
  });

  it('re-encodes RealMedia segments to MPEG-TS', async () => {
    const playlist = await fetchText(`/api/images/${clipHash}/stream/128/index.m3u8`);
    const segmentPath = playlist.body.split('\n').find((line) => line.startsWith('data.ts?start=0&end='));
    if (segmentPath === undefined) {
      throw new Error('Media playlist has no segment to fetch');
    }

    // rv10 is not h264, so the copy path is closed and the segment is re-encoded.
    const response = await client.getBinary(`/api/images/${clipHash}/stream/128/${segmentPath}`);
    expect(response.status).to.equal(200);
    expect(response.contentType).to.equal('video/mp2t');
    // MPEG-TS packets start with the 0x47 sync byte.
    expect(response.bytes[0]).to.equal(0x47);
    expect(response.bytes.length).to.be.above(1000);
  });

  it('deletes and forgets a RealMedia file', async () => {
    const doomedHash = await hashFor('doomed');

    assertStatus(
      await client.delete(`/api/images/${doomedHash}?deleteFile=true`),
      204,
      'DELETE /api/images/:hash?deleteFile=true',
    );

    expect(FS.existsSync(Path.join(server.libraryPath, 'doomed.rm')), 'source file removed').to.equal(false);
    const deleted = assertOk(await client.get<DeletedMedia[]>('/api/deleted'), 'GET /api/deleted');
    expect(deleted).to.deep.include({ hash: doomedHash, path: 'doomed.rm' });
  });
});
