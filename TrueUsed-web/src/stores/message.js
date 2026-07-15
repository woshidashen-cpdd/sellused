import {
  sendMessage as apiSendMessage,
  getConversations,
  getMessages,
  getOnlineUsers,
} from '@/api/chat'
import { Client } from '@stomp/stompjs'
import { defineStore } from 'pinia'
import SockJS from 'sockjs-client'
import { ref } from 'vue'
import { useUserStore } from './user'
import { useNotificationStore } from './notification'

import { showNotify, showFailToast } from 'vant'

// 重连配置常量
const BASE_RECONNECT_DELAY = 1000   // 初始重连延迟 1s
const MAX_RECONNECT_DELAY = 30000   // 最大重连延迟 30s

export const useMessageStore = defineStore('message', () => {
  const unreadCount = ref(0)
  const conversations = ref([])
  const currentConversationId = ref(null)
  const messages = ref([])
  const stompClient = ref(null)
  const isConnected = ref(false)
  // 新增: 连接状态 (disconnected | connecting | connected)
  const connectionState = ref('disconnected')
  // 新增: 重连计数
  const reconnectAttempt = ref(0)
  const onlineUsers = ref(new Set())
  const userStore = useUserStore()
  // 懒加载 notificationStore (避免循环依赖)
  let _notifStore = null
  const getNotifStore = () => {
    if (!_notifStore) _notifStore = useNotificationStore()
    return _notifStore
  }

  const setUnreadCount = (count) => {
    unreadCount.value = count
  }

  // 计算指数退避延迟
  const calcReconnectDelay = () => {
    const delay = Math.min(
      BASE_RECONNECT_DELAY * Math.pow(2, reconnectAttempt.value),
      MAX_RECONNECT_DELAY
    )
    return delay
  }

  // 重新订阅所有 topic（重连后调用）
  const resubscribeAll = () => {
    const client = stompClient.value
    if (!client || !userStore.user?.id) return

    console.log('[WS] Resubscribing to topics...')

    // 订阅在线状态
    client.subscribe('/topic/presence', (message) => {
      try {
        const presence = JSON.parse(message.body)
        handlePresenceUpdate(presence)
      } catch (e) { console.error('[WS] presence parse error', e) }
    })

    // 订阅私聊消息 (/user/queue 方式)
    client.subscribe('/user/queue/messages', (message) => {
      try {
        const msg = JSON.parse(message.body)
        handleIncomingMessage(msg)
      } catch (e) { console.error('[WS] message parse error', e) }
    })

    // 订阅公共聊天广播 (topic 方式，作为 /user/queue 的 fallback)
    client.subscribe('/topic/chat', (message) => {
      try {
        const msg = JSON.parse(message.body)
        // 只处理发给当前用户的会话
        if (msg.conversationId) {
          handleIncomingMessage(msg)
        }
      } catch (e) { console.error('[WS] topic chat parse error', e) }
    })

    // 订阅系统通知
    client.subscribe('/user/queue/notifications', (message) => {
      try {
        const notification = JSON.parse(message.body)
        handleNotification(notification)
      } catch (e) { console.error('[WS] notification parse error', e) }
    })

    console.log('[WS] Resubscribed to all topics')
  }

  const connect = () => {
    if (!userStore.token) {
      console.warn('[WS] No token, skipping connect')
      return
    }
    if (isConnected.value) return

    connectionState.value = 'connecting'
    console.log(`[WS] Connecting... (attempt ${reconnectAttempt.value + 1})`)

    const socket = new SockJS('/api/ws')
    stompClient.value = new Client({
      webSocketFactory: () => socket,
      connectHeaders: {
        Authorization: `Bearer ${userStore.token}`,
      },
      // 新增: 心跳配置
      heartbeatIncoming: 10000,
      heartbeatOutgoing: 10000,
      // 新增: 断线重连延迟
      reconnectDelay: calcReconnectDelay(),

      debug: (str) => {
        // 只在开发环境输出详细日志
        if (import.meta.env.DEV) console.log('[WS]', str)
      },

      onConnect: () => {
        isConnected.value = true
        connectionState.value = 'connected'
        reconnectAttempt.value = 0  // 重置重连计数
        console.log('[WS] Connected successfully')

        // 拉取在线用户
        fetchOnlineUsers()

        // 订阅所有 topic
        resubscribeAll()
      },

      onStompError: (frame) => {
        console.error('[WS] STOMP error:', frame.headers['message'])
        connectionState.value = 'disconnected'
        isConnected.value = false
      },

      onWebSocketClose: () => {
        isConnected.value = false
        connectionState.value = 'disconnected'
        reconnectAttempt.value++
        console.log(`[WS] Closed. Will reconnect in ${calcReconnectDelay()}ms (attempt ${reconnectAttempt.value})`)
      },
    })

    stompClient.value.activate()
  }

  // 主动断开连接
  const disconnect = () => {
    if (stompClient.value) {
      stompClient.value.deactivate()
      stompClient.value = null
      isConnected.value = false
      connectionState.value = 'disconnected'
      reconnectAttempt.value = 0
    }
  }

  // 手动重连（供 UI 重试按钮调用）
  const manualReconnect = () => {
    disconnect()
    connect()
  }

  // ===== 在线状态 =====
  const handlePresenceUpdate = (presence) => {
    if (presence.status === 'ONLINE') {
      onlineUsers.value.add(presence.userId)
    } else {
      onlineUsers.value.delete(presence.userId)
    }
  }

  const fetchOnlineUsers = async () => {
    try {
      const users = await getOnlineUsers()
      if (Array.isArray(users)) {
        onlineUsers.value = new Set(users)
      }
    } catch (error) {
      console.error('[WS] Failed to fetch online users', error)
    }
  }

  // ===== 通知处理 =====
  const handleNotification = (notification) => {
    console.log('[WS] Notification received:', notification)
    // 弹窗提醒
    showNotify({
      type: 'success',
      message: notification.content || '您有一条新通知',
      duration: 3000,
    })
    // 同步到 notification store 的未读数
    try {
      getNotifStore().incrementUnread()
    } catch (e) { /* ignore if store not available */ }
  }

  // 去重缓存：防止 /user/queue 和 /topic/chat 双通道重复
  const _receivedIds = new Set()
  const MAX_RECEIVED_IDS = 200

  // ===== 消息处理 =====
  const handleIncomingMessage = (msg) => {
    // 去重检查
    const msgKey = String(msg.id)
    if (_receivedIds.has(msgKey)) return
    _receivedIds.add(msgKey)
    // 防止 Set 无限增长
    if (_receivedIds.size > MAX_RECEIVED_IDS) {
      const it = _receivedIds.values()
      for (let i = 0; i < 50; i++) _receivedIds.delete(it.next().value)
    }

    console.log('[WS] Incoming message:', msg)
    // 刷新会话列表以更新最新消息和未读数
    fetchConversations()

    // 如果当前正在该会话，直接追加消息
    if (currentConversationId.value && msg.conversationId === currentConversationId.value) {
      if (!messages.value.some((m) => String(m.id) === String(msg.id))) {
        messages.value.push({
          id: msg.id,
          type: 'text',
          content: msg.content,
          isSelf: msg.senderId === userStore.user?.id,
          status: 'sent',
          timestamp: msg.timestamp ? new Date(msg.timestamp).getTime() : Date.now(),
        })
      }
    }
  }

  // 发送消息（带乐观更新和失败处理）
  const sendMessage = async (receiverId, content) => {
    // 乐观更新：先添加到本地列表
    const tempId = `temp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
    const localMsg = {
      id: tempId,
      type: 'text',
      content,
      isSelf: true,
      status: 'sending',
      timestamp: Date.now(),
    }
    messages.value.push(localMsg)

    try {
      const res = await apiSendMessage({ receiverId, content })
      // 替换临时 ID
      const idx = messages.value.findIndex((m) => m.id === tempId)
      if (idx >= 0) {
        messages.value[idx] = {
          ...messages.value[idx],
          id: res.id,
          status: 'sent',
        }
      }
      // 刷新会话列表
      fetchConversations()
    } catch (error) {
      console.error('[WS] Failed to send message', error)
      // 标记发送失败
      const idx = messages.value.findIndex((m) => m.id === tempId)
      if (idx >= 0) {
        messages.value[idx].status = 'failed'
      }
      showFailToast('消息发送失败')
    }
  }

  // 重发失败消息
  const retryMessage = async (tempId) => {
    const idx = messages.value.findIndex((m) => m.id === tempId)
    if (idx < 0) return
    const msg = messages.value[idx]
    // 移除失败的消息
    messages.value.splice(idx, 1)
    // 重新发送
    await sendMessage(msg.receiverId || currentConversationId.value, msg.content)
  }

  // ===== 会话 =====
  const fetchConversations = async () => {
    try {
      const res = await getConversations()
      conversations.value = res
      const totalUnread = res.reduce((sum, c) => sum + (c.unreadCount || 0), 0)
      unreadCount.value = totalUnread
    } catch (error) {
      console.error('[WS] Failed to fetch conversations', error)
    }
  }

  const fetchMessages = async (conversationId) => {
    currentConversationId.value = conversationId
    try {
      const res = await getMessages(conversationId)
      if (!Array.isArray(res)) {
        messages.value = []
        return
      }
      messages.value = res
        .map((msg) => ({
          id: msg.id,
          type: 'text',
          content: msg.content,
          isSelf: msg.self !== undefined ? msg.self : msg.senderId === userStore.user?.id,
          status: 'sent',
          timestamp: msg.timestamp ? new Date(msg.timestamp).getTime() : Date.now(),
        }))
        .reverse()
    } catch (error) {
      console.error('[WS] Failed to fetch messages', error)
    }
  }

  const markConversationAsRead = (conversationId) => {
    const conversation = conversations.value.find((c) => c.id === conversationId)
    if (conversation && conversation.unreadCount > 0) {
      unreadCount.value -= conversation.unreadCount
      conversation.unreadCount = 0
    }
  }

  const fetchUnreadCount = async () => {
    await fetchConversations()
  }

  const clearCurrentConversation = () => {
    currentConversationId.value = null
    messages.value = []
  }

  return {
    unreadCount,
    conversations,
    messages,
    currentConversationId,
    isConnected,
    connectionState,        // 新增
    reconnectAttempt,       // 新增
    onlineUsers,
    setUnreadCount,
    connect,
    disconnect,
    manualReconnect,        // 新增
    sendMessage,
    retryMessage,           // 新增
    fetchConversations,
    fetchMessages,
    markConversationAsRead,
    fetchUnreadCount,
    clearCurrentConversation,
  }
})
