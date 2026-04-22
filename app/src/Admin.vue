<template lang="pug">
  .admin-container
    a.btn.btn-sm.btn-info.btn-admin-refresh(@click='refreshData()', title='Refresh', v-if="loggedIn")
      icon(name="sync-alt")
      |  刷新

    .alert.alert-danger(v-show="error")
      strong
        icon.fa-fw(name="exclamation-triangle")
        |  {{ error }}

    form.well(v-if='!loggedIn', @submit.stop.prevent="login")
      h3 管理员登录
      .form-group
        input.form-control(type='password', v-model='password', autofocus="", placeholder="请输入管理员密码")
      p.text-danger(v-show='passwordWrong')
        strong 密码错误，请重试！
      |
      button.btn.btn-primary(type="submit", :disabled="!password")
        icon.fa-fw(name="sign-in-alt")
        |  登录

    div.admin-content(v-if="loggedIn")
      .stats-section
        h4.section-title 统计概览
        .stats-grid
          .stat-card
            .stat-icon.download-icon
              icon(name="download")
            .stat-info
              .stat-number {{ stats.today.downloads }}
              .stat-label 今日下载
          .stat-card
            .stat-icon.upload-icon
              icon(name="upload")
            .stat-info
              .stat-number {{ stats.today.uploads }}
              .stat-label 今日上传
          .stat-card
            .stat-icon.storage-icon
              icon(name="database")
            .stat-info
              .stat-number {{ humanFileSize(stats.totalStorage) }}
              .stat-label 已用存储空间
          .stat-card
            .stat-icon.disk-icon
              icon(name="hdd")
            .stat-info
              .stat-number {{ humanFileSize(stats.diskSpace.free) }}
              .stat-label 磁盘剩余 ({{ stats.diskSpace.freePercent }}%)

      .disk-section
        h4.section-title 磁盘使用情况
        .disk-bar-wrapper
          .disk-bar
            .disk-bar-used(:style="{ width: stats.diskSpace.usedPercent + '%' }")
          .disk-labels
            .disk-label-left
              span.disk-text 已用: {{ humanFileSize(stats.diskSpace.used) }}
              span.disk-percent.used ({{ stats.diskSpace.usedPercent }}%)
            .disk-label-right
              span.disk-text 总计: {{ humanFileSize(stats.diskSpace.total) }}

      .chart-section(v-if="stats.last24Hours && stats.last24Hours.length > 0")
        h4.section-title 最近24小时趋势
        .chart-wrapper
          .chart-legend
            .legend-item
              span.legend-color.download-color
              span.legend-text 下载次数
            .legend-item
              span.legend-color.access-color
              span.legend-text 访问次数
          .chart-bars-wrapper
            .bar-group(v-for="(data, index) in chartData" :key="index")
              .bar-values
                span(v-if="data.downloads > 0", class="bar-value download-val") {{ data.downloads }}
                span(v-if="data.accesses > 0 && data.downloads !== data.accesses", class="bar-value access-val") {{ data.accesses }}
              .bar-container
                .bar.download-bar(:style="{ height: data.downloadPercent + '%' }")
                .bar.access-bar(:style="{ height: data.accessPercent + '%' }")
              .bar-label {{ data.displayKey }}

      .buckets-section
        h4.section-title 储存桶管理
        .table-responsive
          table.table.table-striped.table-hover.buckets-table
            thead.thead-light
              tr
                th SID
                th 状态
                th 创建时间
                th 最后下载
                th 过期时间
                th 大小
                th 访问
                th 下载
                th 密码错误
                th 操作
            template(v-for="(bucketData, sid) in db")
              tbody(:class="{expanded: expand===sid}")
                tr.bucket-row(@click="expandView(sid)")
                  td.sid-cell
                    | {{ sid }}
                    icon.pull-right(name="key", v-if="sum[sid].password", title="有密码保护")
                  td
                    span.badge(:class="bucketData.locked ? 'badge-danger' : 'badge-success'")
                      | {{ bucketData.locked ? '已停用' : '正常' }}
                  td {{ sum[sid].created | date }}
                  td
                    template(v-if="sum[sid].lastDownload") {{ sum[sid].lastDownload | date}}
                    template(v-else="") -
                  td
                    template(v-if="typeof sum[sid].firstExpire === 'number'") {{ sum[sid].firstExpire | date }}
                    template(v-else)  {{ sum[sid].firstExpire }}
                  td.text-right {{ humanFileSize(sum[sid].size) }}
                  td.text-center
                    span.stat-badge.access-badge {{ bucketData.stats.totalAccesses }}
                  td.text-center
                    span.stat-badge.download-badge {{ bucketData.stats.totalDownloads }}
                  td.text-center
                    span.stat-badge(:class="bucketData.stats.passwordErrors > 0 ? 'error-badge' : ''") {{ bucketData.stats.passwordErrors }}
                  td.actions-cell(@click.stop)
                    .btn-group
                      button.btn.btn-sm(:class="bucketData.locked ? 'btn-outline-success' : 'btn-outline-warning'" @click="toggleBucketLock(sid, bucketData.locked)", :title="bucketData.locked ? '启用储存桶' : '停用储存桶'")
                        icon(v-if="bucketData.locked", name="play")
                        icon(v-else, name="pause")
                      button.btn.btn-sm.btn-outline-info(@click="showPasswordModal(sid)", title="修改密码")
                        icon(name="key")
                      button.btn.btn-sm.btn-outline-danger(@click="confirmDelete(sid)", title="删除储存桶")
                        icon(name="trash")
              tbody.expanded-row(v-if="expand === sid")
                template(v-for="file in bucketData.files")
                  tr.file-row
                    td(colspan="2")
                      icon(name="file", class="file-icon")
                      |  {{ file.metadata.name }}
                    td {{+file.metadata.createdAt | date}}
                    td
                      template(v-if="file.metadata.lastDownload") {{ +file.metadata.lastDownload | date}}
                      template(v-else="") -
                    td
                      template(v-if="typeof file.expireDate === 'number'") {{ file.expireDate | date }}
                      template(v-else) {{ file.expireDate }}
                    td.text-right(colspan="4") {{ humanFileSize(file.size) }}
                    td
            tfoot
              tr
                td(colspan="5")
                td.text-right 总计: {{ humanFileSize(sizeSum) }}
                td(colspan="4")

    .modal-backdrop(v-if="showModal || showDeleteConfirm")
      .modal-dialog(v-if="showModal")
        .modal-header
          h5.modal-title 修改储存桶密码
          button.btn-close(@click="closeModal")
            icon(name="times")
        .modal-body
          .form-group
            label 目标储存桶
            input.form-control(type='text', :value="selectedSid", readonly)
          .form-group
            label 新密码
            input.form-control(type='password', v-model='newPassword', placeholder="留空则移除密码保护", @keyup.enter="changePassword")
          .form-text.text-muted
            | 输入新密码以设置或修改密码保护。留空并确认将移除密码保护。
        .modal-footer
          button.btn.btn-secondary(@click="closeModal") 取消
          button.btn.btn-primary(@click="changePassword", :disabled="changingPassword")
            icon(name="spinner", spin=true, v-if="changingPassword", class="mr-2")
            | {{ changingPassword ? '处理中...' : '确认' }}

      .modal-dialog.modal-danger(v-if="showDeleteConfirm")
        .modal-header
          h5.modal-title 确认删除
          button.btn-close(@click="cancelDelete")
            icon(name="times")
        .modal-body
          .delete-warning
            icon(name="exclamation-triangle", class="warning-icon")
            p 确定要删除储存桶 <strong class="sid-highlight">{{ deleteSid }}</strong> 吗？
          p 此操作将永久删除该储存桶中的所有文件，且无法恢复。
        .modal-footer
          button.btn.btn-secondary(@click="cancelDelete") 取消
          button.btn.btn-danger(@click="deleteBucket", :disabled="deleting")
            icon(name="spinner", spin=true, v-if="deleting", class="mr-2")
            | {{ deleting ? '删除中...' : '确认删除' }}
</template>


<script>
  import 'vue-awesome/icons/exclamation-triangle';
  import 'vue-awesome/icons/sync-alt';
  import 'vue-awesome/icons/sign-in-alt';
  import 'vue-awesome/icons/key';
  import 'vue-awesome/icons/download';
  import 'vue-awesome/icons/upload';
  import 'vue-awesome/icons/database';
  import 'vue-awesome/icons/hdd';
  import 'vue-awesome/icons/play';
  import 'vue-awesome/icons/pause';
  import 'vue-awesome/icons/trash';
  import 'vue-awesome/icons/spinner';
  import 'vue-awesome/icons/times';
  import 'vue-awesome/icons/file';


  export default {
    name: 'app',

    data () {
      return {
        db: {},
        sum: {},
        stats: {
          today: { downloads: 0, uploads: 0, accesses: 0 },
          totalStorage: 0,
          diskSpace: { total: 0, used: 0, free: 0, usedPercent: 0, freePercent: 0 },
          last24Hours: []
        },
        loggedIn: false,
        password: '',
        error: '',
        passwordWrong: false,
        expand: false,
        sizeSum: 0,
        showModal: false,
        selectedSid: '',
        newPassword: '',
        changingPassword: false,
        showDeleteConfirm: false,
        deleteSid: '',
        deleting: false
      }
    },

    computed: {
      chartData() {
        const hours = this.stats.last24Hours || [];
        if (!Array.isArray(hours) || hours.length === 0) return [];

        let maxDownloads = 0;
        let maxAccesses = 0;

        hours.forEach(hour => {
          maxDownloads = Math.max(maxDownloads, hour.downloads);
          maxAccesses = Math.max(maxAccesses, hour.accesses);
        });

        const maxValue = Math.max(maxDownloads, maxAccesses, 1);

        return hours.map(hour => ({
          displayKey: hour.displayKey,
          downloads: hour.downloads,
          accesses: hour.accesses,
          downloadPercent: maxValue > 0 ? (hour.downloads / maxValue * 100) : 0,
          accessPercent: maxValue > 0 ? (hour.accesses / maxValue * 100) : 0
        }));
      }
    },

    methods: {
      expandView(sid) {
        if(this.expand === sid) return this.expand = false;
        this.expand = sid;
      },

      xhrRequest(method, url, data = null) {
        return new Promise((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          xhr.open(method, url);
          xhr.setRequestHeader("x-passwd", this.password);
          if (data) {
            xhr.setRequestHeader("Content-Type", "application/json");
          }
          xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              try {
                resolve(JSON.parse(xhr.responseText));
              } catch (e) {
                resolve(xhr.responseText);
              }
            } else {
              reject({ status: xhr.status, statusText: xhr.statusText, response: xhr.responseText });
            }
          };
          xhr.onerror = () => reject(new Error('Network error'));
          xhr.send(data ? JSON.stringify(data) : null);
        });
      },

      async login() {
        if (!this.password) return;
        try {
          this.db = await this.xhrRequest('GET', 'admin/data.json');
          this.stats = await this.xhrRequest('GET', 'admin/stats.json');
          this.loggedIn = true;
          this.error = '';
          this.passwordWrong = false;
          this.expandDb();
        } catch (e) {
          if (e.status === 403) this.passwordWrong = true;
          else this.error = `${e.status} ${e.statusText}: ${e.response}`;
        }
      },

      async refreshData() {
        if (!this.password) return;
        try {
          this.db = await this.xhrRequest('GET', 'admin/data.json');
          this.stats = await this.xhrRequest('GET', 'admin/stats.json');
          this.expandDb();
          this.error = '';
        } catch (e) {
          if (e.status === 403) {
            this.loggedIn = false;
            this.passwordWrong = true;
          } else {
            this.error = `${e.status} ${e.statusText}: ${e.response}`;
          }
        }
      },

      expandDb() {
        this.sizeSum = 0;
        Object.keys(this.db).forEach(sid => {
          const bucketData = this.db[sid];
          const bucketSum = {
            firstExpire: Number.MAX_SAFE_INTEGER,
            lastDownload: 0,
            created: Number.MAX_SAFE_INTEGER,
            password: false,
            size: 0
          };
          bucketData.files.forEach(file => {
            bucketSum.size += file.size;
            if (file.metadata._password) {
              bucketSum.password = true;
            }
            if (+file.metadata.createdAt < bucketSum.created) {
              bucketSum.created = +file.metadata.createdAt;
            }
            if (file.metadata.lastDownload && +file.metadata.lastDownload > bucketSum.lastDownload) {
              bucketSum.lastDownload = +file.metadata.lastDownload;
            }
            if (file.metadata.retention === 'one-time') {
              bucketSum.firstExpire = 'one-time';
              file.expireDate = file.metadata.retention;
            }
            else {
              file.expireDate = +file.metadata.createdAt + (+file.metadata.retention * 1000);
              if (bucketSum.firstExpire > file.expireDate) bucketSum.firstExpire = file.expireDate;
            }
          });
          this.sizeSum += bucketSum.size;
          this.$set(this.sum, sid, bucketSum);
        });
      },

      async toggleBucketLock(sid, isLocked) {
        const action = isLocked ? 'unlock' : 'lock';
        try {
          await this.xhrRequest('POST', `admin/bucket/${sid}/${action}`);
          this.db[sid].locked = !isLocked;
        } catch (e) {
          this.error = `操作失败: ${e.status} ${e.statusText}`;
        }
      },

      showPasswordModal(sid) {
        this.selectedSid = sid;
        this.newPassword = '';
        this.showModal = true;
      },

      closeModal() {
        this.showModal = false;
        this.selectedSid = '';
        this.newPassword = '';
        this.changingPassword = false;
      },

      async changePassword() {
        this.changingPassword = true;
        try {
          const result = await this.xhrRequest('POST', `admin/bucket/${this.selectedSid}/password`, {
            password: this.newPassword || null
          });
          if (result.hasPassword) {
            this.db[this.selectedSid].files.forEach(file => {
              file.metadata._password = true;
            });
            this.sum[this.selectedSid].password = true;
          } else {
            this.db[this.selectedSid].files.forEach(file => {
              file.metadata._password = false;
            });
            this.sum[this.selectedSid].password = false;
          }
          this.closeModal();
        } catch (e) {
          this.error = `修改密码失败: ${e.status} ${e.statusText}`;
          this.changingPassword = false;
        }
      },

      confirmDelete(sid) {
        this.deleteSid = sid;
        this.showDeleteConfirm = true;
      },

      cancelDelete() {
        this.showDeleteConfirm = false;
        this.deleteSid = '';
        this.deleting = false;
      },

      async deleteBucket() {
        this.deleting = true;
        try {
          await this.xhrRequest('DELETE', `admin/bucket/${this.deleteSid}`);
          this.$delete(this.db, this.deleteSid);
          this.$delete(this.sum, this.deleteSid);
          this.expandDb();
          this.cancelDelete();
        } catch (e) {
          this.error = `删除失败: ${e.status} ${e.statusText}`;
          this.deleting = false;
        }
      },

      humanFileSize(fileSizeInBytes) {
        let i = -1;
        const byteUnits = [' kB', ' MB', ' GB', ' TB', 'PB', 'EB', 'ZB', 'YB'];
        do {
          fileSizeInBytes = fileSizeInBytes / 1024;
          i++;
        } while(fileSizeInBytes > 1024);
        return Math.max(fileSizeInBytes, 0.00).toFixed(2) + byteUnits[i];
      },

    },


  }
</script>

<style scoped>
  .admin-container {
    max-width: 1400px;
    margin: 0 auto;
    padding: 20px;
  }

  .btn-admin-refresh {
    margin-bottom: 20px;
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .well {
    max-width: 400px;
    margin: 50px auto;
    padding: 30px;
    background: #fff;
    border-radius: 8px;
    box-shadow: 0 2px 10px rgba(0,0,0,0.1);
  }

  .well h3 {
    margin-bottom: 20px;
    color: #2c3e50;
  }

  .admin-content {
    display: flex;
    flex-direction: column;
    gap: 24px;
  }

  .section-title {
    font-size: 16px;
    font-weight: 600;
    color: #2c3e50;
    margin: 0 0 16px 0;
    padding-bottom: 8px;
    border-bottom: 2px solid #e9ecef;
  }

  .stats-section, .disk-section, .chart-section, .buckets-section {
    background: #fff;
    border-radius: 12px;
    padding: 24px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.06);
  }

  .stats-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 16px;
  }

  .stat-card {
    display: flex;
    align-items: center;
    padding: 20px;
    background: linear-gradient(135deg, #f8f9fa 0%, #fff 100%);
    border-radius: 10px;
    border: 1px solid #e9ecef;
    transition: transform 0.2s ease, box-shadow 0.2s ease;
  }

  .stat-card:hover {
    transform: translateY(-2px);
    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
  }

  .stat-icon {
    width: 56px;
    height: 56px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 16px;
    flex-shrink: 0;
  }

  .stat-icon .fa-icon {
    color: #fff;
    font-size: 28px;
  }

  .download-icon { background: linear-gradient(135deg, #3498db, #2980b9); }
  .upload-icon { background: linear-gradient(135deg, #2ecc71, #27ae60); }
  .storage-icon { background: linear-gradient(135deg, #f39c12, #e67e22); }
  .disk-icon { background: linear-gradient(135deg, #9b59b6, #8e44ad); }

  .stat-info {
    display: flex;
    flex-direction: column;
  }

  .stat-number {
    font-size: 26px;
    font-weight: 700;
    color: #2c3e50;
    line-height: 1.2;
  }

  .stat-label {
    font-size: 13px;
    color: #7f8c8d;
    margin-top: 4px;
  }

  .disk-bar-wrapper {
    padding: 0 10px;
  }

  .disk-bar {
    height: 28px;
    background: #e9ecef;
    border-radius: 14px;
    overflow: hidden;
    margin-bottom: 12px;
  }

  .disk-bar-used {
    height: 100%;
    background: linear-gradient(90deg, #3498db, #9b59b6);
    border-radius: 14px;
    transition: width 0.5s ease;
  }

  .disk-labels {
    display: flex;
    justify-content: space-between;
    font-size: 14px;
  }

  .disk-label-left, .disk-label-right {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .disk-text {
    color: #2c3e50;
  }

  .disk-percent {
    font-weight: 600;
  }

  .disk-percent.used {
    color: #e74c3c;
  }

  .chart-wrapper {
    padding: 0 10px;
  }

  .chart-legend {
    display: flex;
    gap: 24px;
    margin-bottom: 20px;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 14px;
    color: #555;
  }

  .legend-color {
    width: 16px;
    height: 16px;
    border-radius: 4px;
  }

  .download-color { background: #3498db; }
  .access-color { background: #2ecc71; }

  .chart-bars-wrapper {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    min-height: 180px;
    overflow-x: auto;
    padding-bottom: 10px;
  }

  .bar-group {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 45px;
    flex-shrink: 0;
  }

  .bar-values {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    margin-bottom: 6px;
    min-height: 30px;
  }

  .bar-value {
    font-size: 11px;
    font-weight: 600;
  }

  .bar-value.download-val { color: #3498db; }
  .bar-value.access-val { color: #2ecc71; }

  .bar-container {
    display: flex;
    gap: 4px;
    height: 140px;
    align-items: flex-end;
    padding: 0 2px;
  }

  .bar {
    width: 18px;
    border-radius: 4px 4px 0 0;
    transition: height 0.3s ease;
  }

  .download-bar { background: linear-gradient(180deg, #3498db, #2980b9); }
  .access-bar { background: linear-gradient(180deg, #2ecc71, #27ae60); }

  .bar-label {
    font-size: 11px;
    color: #7f8c8d;
    margin-top: 8px;
    white-space: nowrap;
  }

  .table-responsive {
    overflow-x: auto;
  }

  .buckets-table {
    font-size: 13px;
    margin-bottom: 0;
  }

  .buckets-table th {
    background: #f8f9fa;
    color: #495057;
    font-weight: 600;
    border-bottom: 2px solid #dee2e6;
    white-space: nowrap;
  }

  .buckets-table td,
  .buckets-table th {
    padding: 12px 10px;
    vertical-align: middle;
  }

  .sid-cell {
    font-weight: 600;
    color: #2c3e50;
  }

  .sid-cell .fa-icon {
    margin-left: 6px;
    color: #f39c12;
  }

  .badge {
    padding: 4px 10px;
    border-radius: 20px;
    font-size: 12px;
    font-weight: 500;
  }

  .badge-success {
    background: #d4edda;
    color: #155724;
  }

  .badge-danger {
    background: #f8d7da;
    color: #721c24;
  }

  .stat-badge {
    display: inline-block;
    min-width: 30px;
    padding: 3px 8px;
    background: #e9ecef;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 600;
    text-align: center;
  }

  .access-badge { background: #d1ecf1; color: #0c5460; }
  .download-badge { background: #e2e3f3; color: #383d52; }
  .error-badge { background: #f8d7da; color: #721c24; }

  .actions-cell {
    white-space: nowrap;
  }

  .btn-group {
    display: flex;
    gap: 4px;
  }

  .btn-sm {
    padding: 6px 10px;
    font-size: 12px;
    display: inline-flex;
    align-items: center;
  }

  .bucket-row {
    cursor: pointer;
    transition: background-color 0.2s ease;
  }

  .bucket-row:hover {
    background-color: #f8f9fa;
  }

  .expanded-row {
    background: #fafafa;
  }

  .file-row {
    background: #fdfdfd;
  }

  .file-icon {
    color: #3498db;
    margin-right: 6px;
  }

  .modal-backdrop {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1050;
    padding: 20px;
  }

  .modal-dialog {
    background: #fff;
    border-radius: 12px;
    width: 100%;
    max-width: 450px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.2);
    overflow: hidden;
    animation: modalIn 0.3s ease;
  }

  .modal-dialog.modal-danger {
    max-width: 420px;
  }

  @keyframes modalIn {
    from {
      opacity: 0;
      transform: scale(0.9) translateY(20px);
    }
    to {
      opacity: 1;
      transform: scale(1) translateY(0);
    }
  }

  .modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 16px 20px;
    border-bottom: 1px solid #e9ecef;
    background: #f8f9fa;
  }

  .modal-title {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    color: #2c3e50;
  }

  .btn-close {
    background: none;
    border: none;
    padding: 4px;
    cursor: pointer;
    color: #7f8c8d;
    transition: color 0.2s ease;
  }

  .btn-close:hover {
    color: #2c3e50;
  }

  .modal-body {
    padding: 24px 20px;
  }

  .form-group {
    margin-bottom: 16px;
  }

  .form-group:last-child {
    margin-bottom: 0;
  }

  .form-group label {
    display: block;
    margin-bottom: 6px;
    font-weight: 500;
    color: #2c3e50;
    font-size: 14px;
  }

  .form-control {
    width: 100%;
    padding: 10px 14px;
    border: 1px solid #ddd;
    border-radius: 6px;
    font-size: 14px;
    transition: border-color 0.2s ease, box-shadow 0.2s ease;
  }

  .form-control:focus {
    outline: none;
    border-color: #3498db;
    box-shadow: 0 0 0 3px rgba(52, 152, 219, 0.15);
  }

  .form-text {
    font-size: 13px;
    color: #7f8c8d;
    margin-top: 6px;
  }

  .delete-warning {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    padding: 16px;
    background: #fff3cd;
    border-radius: 8px;
    margin-bottom: 16px;
  }

  .warning-icon {
    font-size: 24px;
    color: #ffc107;
    flex-shrink: 0;
  }

  .delete-warning p {
    margin: 0;
    color: #856404;
    font-size: 14px;
  }

  .sid-highlight {
    background: #fff;
    padding: 2px 6px;
    border-radius: 4px;
    font-family: monospace;
  }

  .modal-body > p:last-child {
    margin: 0;
    font-size: 14px;
    color: #555;
  }

  .modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    padding: 16px 20px;
    border-top: 1px solid #e9ecef;
    background: #f8f9fa;
  }

  .modal-footer .btn {
    padding: 8px 20px;
    font-size: 14px;
  }

  .mr-2 {
    margin-right: 6px;
  }

  tfoot {
    font-weight: bold;
    background: #f8f9fa;
  }

  tfoot td {
    border-top: 2px solid #dee2e6;
  }
</style>
