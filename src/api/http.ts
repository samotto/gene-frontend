import axios from 'axios'

const http = axios.create({
  baseURL: import.meta.env.VITE_API_URL || (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
    ? 'http://127.0.0.1:8000'
    : 'https://api-gene.overturegroup.com'),
  timeout: 10000,
  withCredentials: true,
})

export default http
