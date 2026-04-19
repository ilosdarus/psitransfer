'use strict';
const fsp = require('fs-promise');
const path = require('path');
const os = require('os');
const debug = require('debug')('psitransfer:stats');

class Stats {

  constructor(statsDir) {
    this.statsDir = statsDir;
    this.stats = {
      hourly: {},
      daily: {},
      bucketStats: {}
    };
    this.loaded = false;
  }

  async init() {
    if (this.loaded) return;
    await fsp.ensureDir(this.statsDir);
    await this._loadStats();
    this.loaded = true;
    debug('Stats initialized');
  }

  _getHourKey(timestamp = Date.now()) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}-${String(date.getHours()).padStart(2, '0')}`;
  }

  _getDayKey(timestamp = Date.now()) {
    const date = new Date(timestamp);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  async _loadStats() {
    try {
      const statsFile = path.join(this.statsDir, 'stats.json');
      if (await fsp.exists(statsFile)) {
        this.stats = await fsp.readJson(statsFile);
        debug('Loaded existing stats');
      }
    } catch (e) {
      console.error('Failed to load stats:', e);
    }
  }

  async _saveStats() {
    try {
      const statsFile = path.join(this.statsDir, 'stats.json');
      await fsp.writeJson(statsFile, this.stats);
      debug('Stats saved');
    } catch (e) {
      console.error('Failed to save stats:', e);
    }
  }

  _ensureHourEntry(hourKey) {
    if (!this.stats.hourly[hourKey]) {
      this.stats.hourly[hourKey] = {
        downloads: 0,
        uploads: 0,
        accesses: 0,
        bucketDownloads: {},
        bucketAccesses: {}
      };
    }
  }

  _ensureDayEntry(dayKey) {
    if (!this.stats.daily[dayKey]) {
      this.stats.daily[dayKey] = {
        downloads: 0,
        uploads: 0,
        accesses: 0
      };
    }
  }

  _ensureBucketEntry(sid) {
    if (!this.stats.bucketStats[sid]) {
      this.stats.bucketStats[sid] = {
        totalDownloads: 0,
        totalAccesses: 0,
        passwordErrors: 0,
        lastDownload: null,
        lastAccess: null
      };
    }
  }

  async recordDownload(sid) {
    const hourKey = this._getHourKey();
    const dayKey = this._getDayKey();

    this._ensureHourEntry(hourKey);
    this._ensureDayEntry(dayKey);
    this._ensureBucketEntry(sid);

    this.stats.hourly[hourKey].downloads++;
    if (!this.stats.hourly[hourKey].bucketDownloads[sid]) {
      this.stats.hourly[hourKey].bucketDownloads[sid] = 0;
    }
    this.stats.hourly[hourKey].bucketDownloads[sid]++;

    this.stats.daily[dayKey].downloads++;

    this.stats.bucketStats[sid].totalDownloads++;
    this.stats.bucketStats[sid].lastDownload = Date.now();

    await this._saveStats();
    debug(`Recorded download for bucket ${sid}`);
  }

  async recordUpload(sid) {
    const hourKey = this._getHourKey();
    const dayKey = this._getDayKey();

    this._ensureHourEntry(hourKey);
    this._ensureDayEntry(dayKey);

    this.stats.hourly[hourKey].uploads++;
    this.stats.daily[dayKey].uploads++;

    await this._saveStats();
    debug(`Recorded upload for bucket ${sid}`);
  }

  async recordAccess(sid) {
    const hourKey = this._getHourKey();
    const dayKey = this._getDayKey();

    this._ensureHourEntry(hourKey);
    this._ensureDayEntry(dayKey);
    this._ensureBucketEntry(sid);

    this.stats.hourly[hourKey].accesses++;
    if (!this.stats.hourly[hourKey].bucketAccesses[sid]) {
      this.stats.hourly[hourKey].bucketAccesses[sid] = 0;
    }
    this.stats.hourly[hourKey].bucketAccesses[sid]++;

    this.stats.daily[dayKey].accesses++;

    this.stats.bucketStats[sid].totalAccesses++;
    this.stats.bucketStats[sid].lastAccess = Date.now();

    await this._saveStats();
    debug(`Recorded access for bucket ${sid}`);
  }

  async recordPasswordError(sid) {
    this._ensureBucketEntry(sid);
    this.stats.bucketStats[sid].passwordErrors++;
    await this._saveStats();
    debug(`Recorded password error for bucket ${sid}`);
  }

  getTodayStats() {
    const dayKey = this._getDayKey();
    return this.stats.daily[dayKey] || { downloads: 0, uploads: 0, accesses: 0 };
  }

  getLast24HoursStats() {
    const now = Date.now();
    const result = [];

    for (let i = 23; i >= 0; i--) {
      const timestamp = now - (i * 60 * 60 * 1000);
      const hourKey = this._getHourKey(timestamp);
      const hourStats = this.stats.hourly[hourKey] || {
        downloads: 0,
        uploads: 0,
        accesses: 0,
        bucketDownloads: {},
        bucketAccesses: {}
      };

      const date = new Date(timestamp);
      const displayKey = `${String(date.getHours()).padStart(2, '0')}:00`;

      result.push({
        hour: date.getHours(),
        displayKey: displayKey,
        timestamp: timestamp,
        downloads: hourStats.downloads,
        uploads: hourStats.uploads,
        accesses: hourStats.accesses,
        bucketDownloads: hourStats.bucketDownloads,
        bucketAccesses: hourStats.bucketAccesses
      });
    }

    return result;
  }

  getBucketStats(sid) {
    return this.stats.bucketStats[sid] || {
      totalDownloads: 0,
      totalAccesses: 0,
      passwordErrors: 0,
      lastDownload: null,
      lastAccess: null
    };
  }

  getAllBucketStats() {
    return this.stats.bucketStats;
  }

  getDiskSpace(uploadDir) {
    try {
      const stat = fsp.statSync(uploadDir);
      const drive = path.parse(uploadDir).root;
      let total = 0;
      let free = 0;

      try {
        if (os.platform() === 'win32') {
          const { execSync } = require('child_process');
          const driveLetter = drive.replace(/\\/g, '');
          const result = execSync(`wmic logicaldisk where "DeviceID='${driveLetter}'" get Size,FreeSpace /format:value`, { encoding: 'utf8' });
          const lines = result.split('\n').filter(line => line.trim());
          lines.forEach(line => {
            const [key, value] = line.split('=');
            if (key === 'Size') total = parseInt(value) || 0;
            if (key === 'FreeSpace') free = parseInt(value) || 0;
          });
        } else {
          const statvfs = require('fs').statvfsSync;
          const info = statvfs(uploadDir);
          total = info.f_blocks * info.f_frsize;
          free = info.f_bfree * info.f_frsize;
        }
      } catch (e) {
        console.error('Failed to get disk space:', e);
      }

      const used = total - free;
      const usedPercent = total > 0 ? (used / total * 100).toFixed(2) : 0;
      const freePercent = total > 0 ? (free / total * 100).toFixed(2) : 0;

      return {
        total,
        used,
        free,
        usedPercent: parseFloat(usedPercent),
        freePercent: parseFloat(freePercent)
      };
    } catch (e) {
      console.error('Failed to get disk stats:', e);
      return {
        total: 0,
        used: 0,
        free: 0,
        usedPercent: 0,
        freePercent: 0
      };
    }
  }

  async cleanupOldStats() {
    const now = Date.now();
    const cutoffHour = now - (7 * 24 * 60 * 60 * 1000);
    const cutoffDay = now - (30 * 24 * 60 * 60 * 1000);

    for (const hourKey of Object.keys(this.stats.hourly)) {
      const [year, month, day, hour] = hourKey.split('-').map(Number);
      const hourTime = new Date(year, month - 1, day, hour).getTime();
      if (hourTime < cutoffHour) {
        delete this.stats.hourly[hourKey];
      }
    }

    for (const dayKey of Object.keys(this.stats.daily)) {
      const [year, month, day] = dayKey.split('-').map(Number);
      const dayTime = new Date(year, month - 1, day).getTime();
      if (dayTime < cutoffDay) {
        delete this.stats.daily[dayKey];
      }
    }

    await this._saveStats();
    debug('Cleaned up old stats');
  }
}

module.exports = Stats;
