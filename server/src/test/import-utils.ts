import type { MediaType } from '@vimtur/common';
import { expect } from 'chai';
import { describe, it } from 'mocha';

// Importing ImportUtils pulls in ../config, which validates DATA_PATH/CACHE_PATH/SCHEMA_PATH
// at import time; the mocha gate sets all three (see run-tests.sh).
import { ImportUtils } from '../cache/import-utils';

// getType is the only gate that decides whether a file enters the library:
// ffprobe/ffmpeg auto-detect the container from content everywhere after this.
// The matrix is pinned whole so a dropped case cannot silently stop importing.
const MEDIA_TYPES: Array<{ type: MediaType; extensions: string[] }> = [
  {
    type: 'still',
    extensions: ['png', 'jpg', 'jpeg', 'bmp', 'webp'],
  },
  {
    type: 'gif',
    extensions: ['gif'],
  },
  {
    type: 'video',
    extensions: [
      '3g2',
      '3gp',
      'asf',
      'avi',
      'divx',
      'f4v',
      'flv',
      'm2p',
      'm2t',
      'm2ts',
      'm4v',
      'mkv',
      'mov',
      'mp4',
      'mpe',
      'mpeg',
      'mpg',
      'mts',
      'ogv',
      'rm',
      'rmvb',
      'ts',
      'vob',
      'webm',
      'wmv',
      'xvid',
    ],
  },
];

// Raw elementary streams are deliberately absent: ffprobe reports no duration for them.
const UNSUPPORTED = ['track.mp3', 'notes.txt', 'doc.pdf', 'raw.m2v', 'raw.h264', ''];

describe('ImportUtils.getType', () => {
  it('Maps every supported extension to its media type', () => {
    for (const { type, extensions } of MEDIA_TYPES) {
      for (const extension of extensions) {
        expect(ImportUtils.getType(`file.${extension}`), `file.${extension}`).to.equal(type);
      }
    }
  });

  it('Matches the extension case insensitively', () => {
    expect(ImportUtils.getType('CLIP.MKV')).to.equal('video');
    expect(ImportUtils.getType('Clip.Rm')).to.equal('video');
    expect(ImportUtils.getType('Holiday.MP4')).to.equal('video');
  });

  it('Uses only the last extension of a dotted name', () => {
    expect(ImportUtils.getType('my.clip.mkv')).to.equal('video');
  });

  it('Rejects unsupported extensions and an empty name', () => {
    for (const name of UNSUPPORTED) {
      let message: string | undefined;
      try {
        ImportUtils.getType(name);
      } catch (err: unknown) {
        message = err instanceof Error ? err.message : String(err);
      }
      expect(message, name || 'empty string').to.equal('Unknown filetype');
    }
  });
});
