<template lang="pug">
  .download-app
    a.btn.btn-sm.btn-info.btn-admin-refresh(@click='refreshData()', title='Refresh', v-if="loggedIn")
      icon(name="sync-alt")

    .alert.alert-danger(v-show="error")
      strong
        icon.fa-fw(name="exclamation-triangle")
        |  {{ error }}

    form.well(v-if='!loggedIn', @submit.stop.prevent="login")
      h3 Password
      .form-group
        input.form-control(type='password', v-model='password', autofocus="")
      p.text-danger(v-show='passwordWrong')
        strong Access denied!
      |
      button.btn.btn-primary(type="submit", :disabled="!password")
        icon.fa-fw(name="sign-in-alt")
        |  login

    div(v-if="loggedIn")
      .stats-cards
        .stat-card
          .stat-icon.download-icon
            icon(name="download")
          .stat-content
            .stat-value {{ stats.today.downloads }}
            .stat-label 今日下载

        .stat-card
          .stat-icon.upload-icon
            icon(name="upload")
          .stat-content
            .stat-value {{ stats.today.uploads }}
            .stat-label 今日上传

        .stat-card
          .stat-icon.storage-icon
            icon(name="database")
          .stat-content
            .stat-value {{ humanFileSize(stats.totalStorage) }}
            .stat-label 总存储空间

        .stat-card
          .stat-icon.disk-icon
            icon(name="hdd")
          .stat-content
            .stat-value {{ humanFileSize(stats.diskSpace.free) }}
            .stat-label 磁盘剩余 ({{ stats.diskSpace.freePercent }}%)

      .disk-bar-container
        .disk-bar
          .disk-bar-used(:style="{ width: stats.diskSpace.usedPercent + '%' }")
        .disk-info
          span.disk-used 已用: {{ humanFileSize(stats.diskSpace.used) }} ({{ stats.diskSpace.usedPercent }}%)
          span.disk-total 总计: {{ humanFileSize(stats.diskSpace.total) }}

      .chart-section(v-if="hasChartData")
        h4.chart-title 最近24小时趋势图
        .chart-container
          .chart-legend
            .legend-item
              span.legend-color.download-color
              span 下载次数
            .legend-item
              span.legend-color.access-color
              span 访问次数
          .chart-bars
            .bar-group(v-for="(data, hour) in chartData" :key="hour")
              .bar-value
              .bar-container
                .bar.download-bar(:style="{ height: data.downloadPercent + '%' }")
                .bar.access-bar(:style="{ height: data.accessPercent + '%' }")
              .bar-label {{ hour }}

      h4.buckets-title 储存桶列表
      table.table.table-hover.buckets-table
        thead
          tr
            th SID
            th 状态
            th 创建时间
            th 最后下载
            th 过期时间
            th 大小
            th 访问次数
            th 下载次数
            th 密码错误
            th 操作
        template(v-for="(bucketData, sid) in db")
          tbody(:class="{expanded: expand===sid}")
            tr.bucket(@click="expandView(sid)")
              td
                | {{ sid }}
                icon.pull-right(name="key", v-if="sum[sid].password", title="Password protected")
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
              td.text-center {{ bucketData.stats.totalAccesses }}
              td.text-center {{ bucketData.stats.totalDownloads }}
              td.text-center {{ bucketData.stats.passwordErrors }}
              td.actions-cell(@click.stop)
                button.btn.btn-xs.btn-action(:class="bucketData.locked ? 'btn-success' : 'btn-warning'" @click="toggleBucketLock(sid, bucketData.locked)")
                  icon(v-if="bucketData.locked", name="play")
                  icon(v-else, name="pause")
                button.btn.btn-xs.btn-action.btn-info(@click="showPasswordModal(sid)")
                  icon(name="key")
                button.btn.btn-xs.btn-action.btn-danger(@click="confirmDelete(sid)")
                  icon(name="trash")
          tbody.expanded(v-if="expand === sid")
            template(v-for="file in bucketData.files")
              tr.file
                td(colspan="2") {{ file.metadata.name }}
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
            td.text-right Sum: {{ humanFileSize(sizeSum) }}
            td(colspan="4")

    .modal-overlay(v-if="showModal")
      .modal-content
        h3 修改储存桶密码
        .form-group
          label 新密码 (留空则移除密码)
          input.form-control(type='password', v-model='newPassword', placeholder='输入新密码')
        .modal-actions
          button.btn.btn-default(@click="closeModal") 取消
          button.btn.btn-primary(@click="changePassword", :disabled="changingPassword")
            icon(name="spinner", spin=true, v-if="changingPassword")
            | {{ changingPassword ? ' 处理中...' : ' 确认' }}

    .modal-overlay(v-if="showDeleteConfirm")
      .modal-content
        h3 确认删除
        p 确定要删除储存桶 "{{ deleteSid }}" 及其所有文件吗？此操作不可撤销。
        .modal-actions
          button.btn.btn-default(@click="cancelDelete") 取消
          button.btn.btn-danger(@click="deleteBucket", :disabled="deleting")
            icon(name="spinner", spin=true, v-if="deleting")
            | {{ deleting ? ' 删除中...' : ' 确认删除' }}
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
          last24Hours: {}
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
      hasChartData() {
        return Object.keys(this.stats.last24Hours).length > 0;
      },
      chartData() {
        const hours = Object.keys(this.stats.last24Hours).sort();
        const result = {};
        let maxDownloads = 0;
        let maxAccesses = 0;

        hours.forEach(hour => {
          const data = this.stats.last24Hours[hour];
          maxDownloads = Math.max(maxDownloads, data.downloads);
          maxAccesses = Math.max(maxAccesses, data.accesses);
        });

        const maxValue = Math.max(maxDownloads, maxAccesses, 1);

        hours.forEach(hour => {
          const data = this.stats.last24Hours[hour];
          result[hour] = {
            downloads: data.downloads,
            accesses: data.accesses,
            downloadPercent: maxValue > 0 ? (data.downloads / maxValue * 100) : 0,
            accessPercent: maxValue > 0 ? (data.accesses / maxValue * 100) : 0
          };
        });

        return result;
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

<style>
  .stats-cards {
    display: flex;
    gap: 15px;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }

  .stat-card {
    display: flex;
    align-items: center;
    background: #fff;
    border-radius: 8px;
    padding: 15px 20px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
    min-width: 180px;
    flex: 1;
  }

  .stat-icon {
    width: 50px;
    height: 50px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    margin-right: 15px;
  }

  .stat-icon .fa-icon {
    color: #fff;
    font-size: 24px;
  }

  .download-icon { background: #3498db; }
  .upload-icon { background: #2ecc71; }
  .storage-icon { background: #f39c12; }
  .disk-icon { background: #9b59b6; }

  .stat-content {
    display: flex;
    flex-direction: column;
  }

  .stat-value {
    font-size: 24px;
    font-weight: bold;
    color: #2c3e50;
  }

  .stat-label {
    font-size: 12px;
    color: #7f8c8d;
    margin-top: 2px;
  }

  .disk-bar-container {
    background: #fff;
    border-radius: 8px;
    padding: 15px 20px;
    margin-bottom: 20px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  }

  .disk-bar {
    height: 20px;
    background: #ecf0f1;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 8px;
  }

  .disk-bar-used {
    height: 100%;
    background: linear-gradient(90deg, #3498db, #9b59b6);
    transition: width 0.3s ease;
  }

  .disk-info {
    display: flex;
    justify-content: space-between;
    font-size: 12px;
    color: #7f8c8d;
  }

  .disk-used { color: #e74c3c; }
  .disk-total { color: #2c3e50; }

  .chart-section {
    background: #fff;
    border-radius: 8px;
    padding: 20px;
    margin-bottom: 20px;
    box-shadow: 0 2px 8px rgba(0,0,0,0.1);
  }

  .chart-title {
    margin: 0 0 15px 0;
    color: #2c3e50;
    font-size: 16px;
  }

  .chart-legend {
    display: flex;
    gap: 20px;
    margin-bottom: 15px;
  }

  .legend-item {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    color: #7f8c8d;
  }

  .legend-color {
    width: 12px;
    height: 12px;
    border-radius: 2px;
  }

  .download-color { background: #3498db; }
  .access-color { background: #2ecc71; }

  .chart-container {
    overflow-x: auto;
  }

  .chart-bars {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    min-height: 150px;
    padding-bottom: 25px;
  }

  .bar-group {
    display: flex;
    flex-direction: column;
    align-items: center;
    min-width: 40px;
  }

  .bar-value {
    font-size: 10px;
    color: #7f8c8d;
    margin-bottom: 5px;
    min-height: 14px;
  }

  .bar-container {
    display: flex;
    gap: 3px;
    height: 120px;
    align-items: flex-end;
  }

  .bar {
    width: 15px;
    border-radius: 3px 3px 0 0;
    transition: height 0.3s ease;
  }

  .download-bar { background: #3498db; }
  .access-bar { background: #2ecc71; }

  .bar-label {
    font-size: 10px;
    color: #7f8c8d;
    margin-top: 5px;
  }

  .buckets-title {
    margin: 20px 0 10px 0;
    color: #2c3e50;
    font-size: 16px;
  }

  .buckets-table {
    font-size: 13px;
  }

  .buckets-table th {
    background: #f8f9fa;
    color: #495057;
  }

  .buckets-table td,
  .buckets-table th {
    padding: 8px 6px;
    vertical-align: middle;
  }

  .badge {
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 11px;
  }

  .badge-success {
    background: #d4edda;
    color: #155724;
  }

  .badge-danger {
    background: #f8d7da;
    color: #721c24;
  }

  .actions-cell {
    white-space: nowrap;
  }

  .btn-action {
    padding: 3px 8px;
    margin-right: 3px;
  }

  .btn-action:last-child {
    margin-right: 0;
  }

  .modal-overlay {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    background: rgba(0,0,0,0.5);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 1000;
  }

  .modal-content {
    background: #fff;
    border-radius: 8px;
    padding: 25px;
    min-width: 350px;
    max-width: 90%;
    box-shadow: 0 4px 20px rgba(0,0,0,0.3);
  }

  .modal-content h3 {
    margin: 0 0 15px 0;
    color: #2c3e50;
  }

  .modal-content p {
    color: #7f8c8d;
    margin-bottom: 20px;
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 20px;
  }

  .bucket {
    cursor: pointer;
  }

  .expanded {
    background: #fafafa;
  }

  .expanded .bucket td {
    font-weight: bold;
  }

  tfoot {
    font-weight: bold;
  }

  .btn-admin-refresh {
    margin-bottom: 10px;
  }
</style>
