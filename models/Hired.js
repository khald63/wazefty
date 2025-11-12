const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Hired = sequelize.define('Hired', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  jobId: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'jobs',
      key: 'id'
    }
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true
  },
  resume: {
    type: DataTypes.STRING,
    allowNull: true
  },
  hiredAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  }
}, {
  tableName: 'hired',
  timestamps: false
});

// Associations
Hired.associate = function(models) {
  Hired.belongsTo(models.Job, {
    foreignKey: 'jobId',
    as: 'Job'
  });
};

module.exports = Hired;