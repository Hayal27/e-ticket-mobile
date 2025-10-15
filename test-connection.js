// Simple test to verify network connectivity
const API_URL = 'http://192.168.8.121:5000';

console.log('Testing connection to:', API_URL);

fetch(API_URL)
  .then(response => {
    console.log('✅ Connection successful!');
    console.log('Status:', response.status);
    return response.text();
  })
  .then(data => {
    console.log('Response:', data);
  })
  .catch(error => {
    console.error('❌ Connection failed:', error);
    console.error('Error message:', error.message);
  });
